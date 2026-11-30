import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { buildApp } from '../src/app.ts';
import { memoryStore } from '../src/store.ts';
import { sightConfig, type Config } from '../src/config.ts';
import { checkJob, offlineNote } from '../src/laptop/jobs.ts';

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

async function linked() {
  const app = await buildApp({ config, store: memoryStore() });
  const reg = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'ada@example.com', password: 'password123', name: 'Ada' } });
  const h = { authorization: `Bearer ${reg.json().token}` };
  const { code } = (await app.inject({ method: 'POST', url: '/laptop/pair', headers: h })).json();
  assert.match(code, /^\d{6}$/);
  const hello = await app.inject({ method: 'POST', url: '/laptop/hello', payload: { code, name: 'Ada’s ThinkPad', os: 'windows', macs: ['AA-BB-CC-DD-EE-FF', 'junk'], broadcast: '192.168.1.255' } });
  assert.equal(hello.statusCode, 200);
  const { token, device } = hello.json();
  return { app, h, d: { 'x-kin-device': token }, token, device };
}

test('jobs are checked: no money, no deleting, shutting down needs a yes', () => {
  assert.equal(checkJob({ do: 'open_url', url: 'javascript:alert(1)' }).ok, false);
  assert.equal(checkJob({ do: 'open_url', url: 'https://youtube.com' }).ok, true);
  assert.equal(checkJob({ do: 'screen_task', goal: 'pay my DSTV bill' }).ok, false);
  assert.equal(checkJob({ do: 'screen_task', goal: 'play the next episode on Netflix' }).ok, true);
  assert.equal(checkJob({ do: 'shutdown' }).ok, false);
  assert.equal(checkJob({ do: 'shutdown', confirmed: true }).ok, true);
  assert.equal(checkJob({ do: 'rm -rf' }).ok, false);
  assert.match(offlineNote('ThinkPad', null, true)!, /wake it/);
});

test('link a laptop with a code, once', async () => {
  const { app, h, device } = await linked();
  assert.equal(device.canWake, true);
  assert.deepEqual(device.macs, ['aa:bb:cc:dd:ee:ff']);
  const list = (await app.inject({ method: 'GET', url: '/laptop/devices', headers: h })).json().devices;
  assert.equal(list.length, 1);
  assert.equal(list[0].online, true);
  assert.equal((await app.inject({ method: 'POST', url: '/laptop/hello', payload: { code: '000000' } })).statusCode, 400);
});

test('a job goes to the laptop and its result comes back', async () => {
  const { app, h, d, device } = await linked();
  const sent = await app.inject({ method: 'POST', url: '/laptop/jobs', headers: h, payload: { device: device.id, job: { do: 'open_url', url: 'https://kinmi.me' } } });
  assert.equal(sent.statusCode, 200);
  assert.equal(sent.json().note, null);
  const id = sent.json().item.id;

  const inbox = (await app.inject({ method: 'GET', url: '/laptop/inbox', headers: d })).json().items;
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].body.url, 'https://kinmi.me');
  // Taken once, not twice
  assert.equal((await app.inject({ method: 'GET', url: '/laptop/inbox', headers: d })).json().items.length, 0);

  await app.inject({ method: 'POST', url: `/laptop/items/${id}/state`, headers: d, payload: { state: 'done', result: 'Opened kinmi.me' } });
  const item = (await app.inject({ method: 'GET', url: `/laptop/items/${id}`, headers: h })).json();
  assert.equal(item.state, 'done');
  assert.equal(item.result, 'Opened kinmi.me');

  assert.equal((await app.inject({ method: 'POST', url: '/laptop/jobs', headers: h, payload: { device: device.id, job: { do: 'shutdown' } } })).json().error, 'refused');
});

test('a waiting laptop hears about a job straight away', async () => {
  const { app, h, d, device } = await linked();
  const started = Date.now();
  const poll = app.inject({ method: 'GET', url: '/laptop/inbox?wait=10', headers: d });
  await new Promise((r) => setTimeout(r, 100));
  await app.inject({ method: 'POST', url: '/laptop/jobs', headers: h, payload: { device: device.id, job: { do: 'ring' } } });
  const items = (await poll).json().items;
  assert.equal(items[0].body.do, 'ring');
  assert.ok(Date.now() - started < 3000);
});

test('clipboard sync both ways keeps only the newest', async () => {
  const { app, h, d, device } = await linked();
  await app.inject({ method: 'POST', url: '/laptop/send', headers: d, payload: { kind: 'clip', text: 'first' } });
  await app.inject({ method: 'POST', url: '/laptop/send', headers: d, payload: { kind: 'clip', text: 'second' } });
  const phone = (await app.inject({ method: 'GET', url: '/laptop/inbox', headers: h })).json().items;
  assert.deepEqual(phone.map((x: { body: { text: string } }) => x.body.text), ['second']);

  await app.inject({ method: 'POST', url: '/laptop/send', headers: h, payload: { device: device.id, kind: 'link', text: 'https://kinmi.me' } });
  assert.equal((await app.inject({ method: 'GET', url: '/laptop/inbox', headers: d })).json().items[0].kind, 'link');
  assert.equal((await app.inject({ method: 'POST', url: '/laptop/send', headers: h, payload: { device: device.id, kind: 'link', text: 'not a link' } })).statusCode, 400);
});

test('files go across and only the two ends can fetch them', async () => {
  const { app, h, d } = await linked();
  const up = await app.inject({ method: 'POST', url: '/laptop/files?name=notes.txt&type=text/plain', headers: { ...d, 'content-type': 'application/octet-stream' }, payload: Buffer.from('hello from the laptop') });
  assert.equal(up.statusCode, 200);
  const id = up.json().item.id;
  const got = await app.inject({ method: 'GET', url: `/laptop/files/${id}`, headers: h });
  assert.equal(got.body, 'hello from the laptop');
  assert.match(String(got.headers['content-disposition']), /notes\.txt/);
  assert.equal((await app.inject({ method: 'GET', url: `/laptop/files/${id}` })).statusCode, 401);
});

test('unlinking stops the laptop', async () => {
  const { app, h, d, device } = await linked();
  assert.equal((await app.inject({ method: 'DELETE', url: `/laptop/devices/${device.id}`, headers: h })).statusCode, 204);
  assert.equal((await app.inject({ method: 'GET', url: '/laptop/inbox', headers: d })).statusCode, 401);
});

test('a linked laptop can use its owner\'s credits', async () => {
  const { app, token } = await linked();
  // No Anthropic key on this server, so the relay says it isn't set up rather than unauthorized.
  const r = await app.inject({ method: 'POST', url: '/claude/v1/messages', headers: { authorization: `Bearer ${token}` }, payload: { messages: [] } });
  assert.notEqual(r.statusCode, 401);
});
