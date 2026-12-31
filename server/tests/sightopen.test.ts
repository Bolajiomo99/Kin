import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { buildApp } from '../src/app.ts';
import { memoryStore } from '../src/store.ts';
import { sightConfig, sightServices, type Config } from '../src/config.ts';
import { osmMaps, stepWords } from '../src/sight/osm.ts';

process.env.NODE_ENV = 'test';
const json = (b: object, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

const config = (env: Record<string, string> = {}): Config => ({
  port: 0,
  publicUrl: 'https://api.test',
  jwtSecret: 'x'.repeat(40),
  encryptionKey: randomBytes(32).toString('hex'),
  databaseUrl: null,
  google: null,
  appScheme: 'kin',
  credits: { anthropicKey: null, model: 'm', markup: 3, ngnPerUsd: 1600, paystackSecret: null, paystackCurrencies: ['NGN'], play: null },
  sight: sightConfig(env),
});

const route = {
  routes: [
    {
      distance: 420,
      legs: [
        {
          steps: [
            { distance: 100, name: 'Allen Avenue', maneuver: { type: 'depart', location: [3.35, 6.6] } },
            { distance: 320, name: 'Opebi Road', maneuver: { type: 'turn', modifier: 'left', location: [3.351, 6.6] } },
            { distance: 0, name: '', maneuver: { type: 'arrive', modifier: 'right', location: [3.352, 6.602] } },
          ],
        },
      ],
    },
  ],
};

function maps(calls: string[], over: { google?: object } = {}): typeof fetch {
  return async (url) => {
    const u = String(url);
    calls.push(u);
    if (u.includes('nominatim') && u.includes('/search'))
      return json([
        { lat: '6.70', lon: '3.40', name: 'Far Pharmacy', display_name: 'Far Pharmacy, Ikorodu, Lagos' },
        { lat: '6.602', lon: '3.352', name: 'HealthPlus', display_name: 'HealthPlus, Opebi Road, Ikeja, Lagos' },
      ]);
    if (u.includes('nominatim')) return json({ address: { road: 'Allen Avenue', suburb: 'Ikeja', city: 'Lagos' } });
    if (u.includes('routed-foot')) return json(route);
    if (u.includes('googleapis')) return json(over.google ?? { status: 'REQUEST_DENIED' });
    return json({});
  };
}

test('walking, places and status work before signing in, from OpenStreetMap', async () => {
  const calls: string[] = [];
  const app = await buildApp({ config: config({ GOOGLE_MAPS_KEY: 'secret' }), store: memoryStore(), fetch: maps(calls) });
  assert.equal((await app.inject('/sight/status')).statusCode, 200);
  const w = (await app.inject('/sight/walk?lat=6.6&lon=3.35&to=the%20nearest%20pharmacy')).json();
  assert.equal(w.place.name, 'HealthPlus');
  assert.equal(w.steps[1].text, 'turn left onto Opebi Road, then walk for 320 metres');
  assert.equal(w.steps[1].maneuver, 'left');
  assert.deepEqual([w.steps[0].lat, w.steps[0].lon], [6.6, 3.351]);
  assert.match(calls[0], /q=pharmacy&/);
  assert.equal((await app.inject('/sight/place?lat=6.6&lon=3.35')).json().address, 'Allen Avenue, Ikeja, Lagos');
  assert.ok(!calls.some((c) => c.includes('googleapis')), 'the paid map is not used for strangers');
  assert.equal((await app.inject('/sight/walk?to=home')).statusCode, 400);
  assert.equal((await app.inject('/sight/place')).statusCode, 400);
  // Private things still need a sign-in.
  assert.equal((await app.inject('/sight/profile')).statusCode, 401);
  assert.equal((await app.inject({ method: 'POST', url: '/sight/say', payload: { text: 'hi', lang: 'yo' } })).statusCode, 401);
});

test('a saved place is not searched for, and a refused Google key falls back', async () => {
  const calls: string[] = [];
  const app = await buildApp({ config: config({ GOOGLE_MAPS_KEY: 'bad' }), store: memoryStore(), fetch: maps(calls) });
  const w = (await app.inject('/sight/walk?lat=6.6&lon=3.35&to=home&tlat=6.602&tlon=3.352')).json();
  assert.equal(w.place.name, 'home');
  assert.ok(!calls.some((c) => c.includes('/search')));
  const reg = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'a@example.com', password: 'password123', name: 'A' } });
  const h = { authorization: `Bearer ${reg.json().token}` };
  assert.equal((await app.inject({ url: '/sight/walk?lat=6.6&lon=3.35&to=pharmacy', headers: h })).json().place.name, 'HealthPlus');
  assert.equal((await app.inject({ url: '/sight/walk?lat=6.6&lon=3.35&to=abuja&tlat=9.05&tlon=7.49', headers: h })).json().error, 'no_route');
});

test('OpenStreetMap is asked one thing at a time, and the same thing only once', async () => {
  let now = 0;
  let most = 0;
  let count = 0;
  const m = osmMaps(async () => {
    most = Math.max(most, ++now);
    count += 1;
    await new Promise((r) => setTimeout(r, 5));
    now -= 1;
    return json({ address: { road: `R${count}` } });
  }, 0);
  await Promise.all([1, 2, 3, 4].map((i) => m.address({ lat: 6 + i, lon: 3 })));
  await m.address({ lat: 7, lon: 3 });
  assert.equal(most, 1);
  assert.equal(count, 4);
  const crowd = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => m.address({ lat: 20 + i, lon: 3 })));
  assert.ok(crowd.some((r) => r.status === 'rejected' && r.reason.message === 'busy'));
});

test('map steps are easy to hear', () => {
  assert.equal(stepWords({ distance: 52, maneuver: { type: 'turn', modifier: 'slight right', location: [0, 0] } }), 'bear right, then walk for 50 metres');
  assert.equal(stepWords({ distance: 0, maneuver: { type: 'arrive', location: [0, 0] } }), 'you should be there');
});

test('Nigerian voices translate, then speak, and say when they are not switched on', async () => {
  const calls: { u: string; b: string }[] = [];
  const f: typeof fetch = async (u, i) => {
    calls.push({ u: String(u), b: String(i?.body) });
    return String(u).endsWith('/translate') ? json({ text: 'Ẹ káàárọ̀' }) : new Response(new Uint8Array([1, 2, 3]));
  };
  for (const env of [{}, { SPITCH_API_KEY: 'k' }] as Record<string, string>[]) {
    const app = await buildApp({ config: config(env), store: memoryStore(), fetch: f });
    const reg = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'a@example.com', password: 'password123', name: 'A' } });
    const say = () => app.inject({ method: 'POST', url: '/sight/say', headers: { authorization: `Bearer ${reg.json().token}` }, payload: { text: 'Good morning', lang: 'yo' } });
    const r = await say();
    if (!env.SPITCH_API_KEY) {
      assert.equal(r.json().error, 'naija_voice_not_ready');
      continue;
    }
    assert.equal(r.json().audio, 'AQID');
    await say();
    assert.equal(calls.length, 2, 'the second time comes from memory');
    assert.match(calls[1].b, /Ẹ káàárọ̀/);
  }
});

test('the start-up line names services and never shows a key', () => {
  const line = sightServices(sightConfig({ GOOGLE_MAPS_KEY: 'topsecret', JOOBLE_API_KEY: 'hidden' }));
  assert.match(line, /on: Google Maps, jobs in Nigeria\./);
  assert.ok(!/topsecret|hidden/.test(line));
});
