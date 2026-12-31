import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { buildApp } from '../src/app.ts';
import { memoryStore } from '../src/store.ts';
import { sightConfig, type Config } from '../src/config.ts';

process.env.NODE_ENV = 'test';

const config: Config = {
  port: 0,
  publicUrl: 'https://api.test',
  jwtSecret: 'x'.repeat(40),
  encryptionKey: randomBytes(32).toString('hex'),
  databaseUrl: null,
  google: { clientId: 'cid', clientSecret: 'csec' },
  appScheme: 'kin',
  credits: { anthropicKey: null, model: 'claude-sonnet-5-5', markup: 3, ngnPerUsd: 1600, paystackSecret: null, paystackCurrencies: ['NGN'], flutterwave: null, play: null },
  sight: sightConfig(),
};

// A pretend Google so the OAuth flow can be tested end to end.
const fakeGoogle: typeof fetch = async (url, init) => {
  const u = String(url);
  const json = (b: object, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  if (u.includes('/token')) {
    const body = new URLSearchParams(String(init?.body));
    if (body.get('grant_type') === 'authorization_code') return json({ refresh_token: 'r-123', access_token: 'a-1' });
    if (body.get('refresh_token') === 'r-123') return json({ access_token: 'a-2', expires_in: 3599 });
    return json({ error: 'invalid_grant' }, 400);
  }
  if (u.includes('userinfo')) return json({ email: 'ada@gmail.com' });
  return json({});
};

async function setup() {
  const app = await buildApp({ config, store: memoryStore(), fetch: fakeGoogle });
  const reg = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'Ada@Example.com', password: 'password123', name: 'Ada' } });
  const { token } = reg.json();
  return { app, token, h: { authorization: `Bearer ${token}` } };
}

test('register, login and me', async () => {
  const { app, h } = await setup();
  assert.equal((await app.inject({ method: 'GET', url: '/me', headers: h })).json().email, 'ada@example.com');
  assert.equal((await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'ada@example.com', password: 'password123' } })).statusCode, 200);
  assert.equal((await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'ada@example.com', password: 'nope' } })).statusCode, 401);
  assert.equal((await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'ghost@example.com', password: 'nope' } })).json().error, 'bad_login');
});

test('register checks input and duplicates', async () => {
  const { app } = await setup();
  assert.equal((await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'bad', password: 'password123' } })).json().error, 'bad_email');
  assert.equal((await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'b@b.co', password: 'short' } })).json().error, 'weak_password');
  assert.equal((await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'ada@example.com', password: 'password123' } })).statusCode, 409);
});

test('no token, no data', async () => {
  const { app } = await setup();
  assert.equal((await app.inject({ method: 'GET', url: '/kin' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/kin', headers: { authorization: 'Bearer junk' } })).statusCode, 401);
});

test('backup and restore the fox', async () => {
  const { app, h } = await setup();
  assert.equal((await app.inject({ method: 'GET', url: '/kin', headers: h })).body, 'null');
  const snap = { pet: { xp: 120 }, settings: { kinName: 'Moth' }, updatedAt: 1 };
  assert.equal((await app.inject({ method: 'PUT', url: '/kin', headers: h, payload: snap })).statusCode, 200);
  assert.deepEqual((await app.inject({ method: 'GET', url: '/kin', headers: h })).json(), snap);
  assert.equal((await app.inject({ method: 'PUT', url: '/kin', headers: h, payload: { nope: 1 } })).statusCode, 400);
});

test('google link flow: state, callback, token, unlink', async () => {
  const { app, h } = await setup();
  const { url } = (await app.inject({ method: 'POST', url: '/oauth/google/link', headers: h })).json();
  const state = new URL(url).searchParams.get('state')!;
  assert.match(url, /access_type=offline/);

  const bad = await app.inject({ method: 'GET', url: '/oauth/google/callback?code=c&state=forged' });
  assert.match(String(bad.headers.location), /ok=0/);

  const cb = await app.inject({ method: 'GET', url: `/oauth/google/callback?code=c&state=${encodeURIComponent(state)}` });
  assert.equal(cb.headers.location, 'kin://oauth?provider=google&ok=1');
  assert.equal((await app.inject({ method: 'GET', url: '/me', headers: h })).json().google.email, 'ada@gmail.com');

  const tok = (await app.inject({ method: 'POST', url: '/oauth/google/token', headers: h })).json();
  assert.equal(tok.access_token, 'a-2');

  assert.equal((await app.inject({ method: 'DELETE', url: '/oauth/google', headers: h })).statusCode, 204);
  assert.equal((await app.inject({ method: 'POST', url: '/oauth/google/token', headers: h })).statusCode, 404);
});

test('deleting the account removes everything', async () => {
  const { app, h } = await setup();
  await app.inject({ method: 'PUT', url: '/kin', headers: h, payload: { pet: {}, settings: {} } });
  assert.equal((await app.inject({ method: 'DELETE', url: '/me', headers: h })).statusCode, 204);
  assert.equal((await app.inject({ method: 'GET', url: '/me', headers: h })).statusCode, 401);
});

test('bodyless POSTs with a JSON content type still work', async () => {
  const { app, h } = await setup();
  const r = await app.inject({ method: 'POST', url: '/oauth/google/link', headers: { ...h, 'content-type': 'application/json' } });
  assert.equal(r.statusCode, 200);
  assert.match(r.json().url, /accounts\.google\.com/);
  const bad = await app.inject({ method: 'POST', url: '/auth/login', headers: { 'content-type': 'application/json' }, payload: '{nope' });
  assert.equal(bad.statusCode, 400);
});
