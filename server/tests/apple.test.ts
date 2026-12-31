import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { X509Certificate, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../src/app.ts';
import { memoryStore } from '../src/store.ts';
import { sightConfig, type Config } from '../src/config.ts';
import { APPLE_ROOT, readApplePurchase } from '../src/apple.ts';

process.env.NODE_ENV = 'test';

// A pretend App Store: a root, a middle and a leaf certificate with Apple's two marks on them.
function fakeStore(marks = true) {
  const dir = mkdtempSync(join(tmpdir(), 'kin-apple-'));
  const at = (f: string) => join(dir, f);
  const ssl = (...a: string[]) => execFileSync('openssl', a, { stdio: 'pipe' });
  for (const n of ['root', 'middle', 'leaf']) ssl('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', at(`${n}.key`));
  ssl('req', '-x509', '-new', '-key', at('root.key'), '-subj', '/CN=Root', '-days', '3650', '-out', at('root.pem'), '-addext', 'basicConstraints=critical,CA:TRUE');
  const issue = (name: string, by: string, ext: string) => {
    writeFileSync(at(`${name}.ext`), ext);
    ssl('req', '-new', '-key', at(`${name}.key`), '-subj', `/CN=${name}`, '-out', at(`${name}.csr`));
    ssl('x509', '-req', '-in', at(`${name}.csr`), '-CA', at(`${by}.pem`), '-CAkey', at(`${by}.key`), '-CAcreateserial', '-days', '3650', '-extfile', at(`${name}.ext`), '-out', at(`${name}.pem`));
  };
  issue('middle', 'root', `basicConstraints=critical,CA:TRUE\n${marks ? '1.2.840.113635.100.6.2.1=DER:0500\n' : ''}`);
  issue('leaf', 'middle', `basicConstraints=CA:FALSE\n${marks ? '1.2.840.113635.100.6.11.1=DER:0500\n' : ''}`);
  const certs = ['leaf', 'middle', 'root'].map((n) => new X509Certificate(readFileSync(at(`${n}.pem`))));
  const key = readFileSync(at('leaf.key'), 'utf8');
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return {
    root: certs[2].fingerprint256,
    signed(over: Record<string, unknown> = {}) {
      const head = b64({ alg: 'ES256', x5c: certs.map((c) => c.raw.toString('base64')) });
      const body = b64({ transactionId: '1001', productId: 'kin_credits_small', bundleId: 'com.bolaji.kin', environment: 'Production', quantity: 1, signedDate: Date.now() + 1000, ...over });
      return `${head}.${body}.${sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
    },
  };
}

const shop = fakeStore();
const apple = { bundleId: 'com.bolaji.kin', root: shop.root };

async function setup() {
  const config: Config = {
    port: 0,
    publicUrl: 'https://api.test',
    jwtSecret: 'x'.repeat(40),
    encryptionKey: randomBytes(32).toString('hex'),
    databaseUrl: null,
    google: null,
    appScheme: 'kin',
    credits: { anthropicKey: 'sk-owner', model: 'claude-sonnet-5-5', markup: 3, ngnPerUsd: 1600, paystackSecret: null, paystackCurrencies: ['NGN'], play: null, apple },
    sight: sightConfig(),
  };
  const app = await buildApp({ config, store: memoryStore(), fetch: async () => new Response('{}', { status: 404 }) });
  const reg = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'ada@example.com', password: 'password123', name: 'Ada' } });
  const headers = { authorization: `Bearer ${reg.json().token}` };
  return { app, buy: (purchase: string) => app.inject({ method: 'POST', url: '/credits/apple', headers, payload: { purchase } }), headers };
}

test('an App Store purchase adds credits once', async () => {
  const { buy, app, headers } = await setup();
  assert.equal((await app.inject({ method: 'GET', url: '/credits', headers })).json().apple, true);
  const p = shop.signed();
  assert.equal((await buy(p)).json().balance, 1000);
  assert.equal((await buy(p)).json().balance, 1000);
  assert.equal((await buy(shop.signed({ transactionId: '1002', productId: 'kin_credits_medium' }))).json().balance, 3750);
});

test('changed, refunded, foreign and unknown purchases add nothing', async () => {
  const { buy } = await setup();
  const [h, b, s] = shop.signed().split('.');
  const swapped = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(b, 'base64url').toString()), productId: 'kin_credits_large' })).toString('base64url');
  for (const bad of ['', 'a.b.c', `${h}.${swapped}.${s}`, shop.signed({ bundleId: 'com.other' }), shop.signed({ productId: 'something' }), shop.signed({ revocationDate: 1 }), shop.signed({ signedDate: 1 })])
    assert.equal((await buy(bad)).statusCode, 400);
});

test('only certificates from the right root with the App Store marks count', () => {
  assert.ok(readApplePurchase(shop.signed(), apple));
  assert.equal(readApplePurchase(shop.signed(), { ...apple, root: APPLE_ROOT }), null);
  const plain = fakeStore(false);
  assert.equal(readApplePurchase(plain.signed(), { ...apple, root: plain.root }), null);
});

test('test purchases work a few times and then stop', async () => {
  const { buy } = await setup();
  for (let i = 1; i <= 3; i++) assert.equal((await buy(shop.signed({ transactionId: `t${i}`, environment: 'Sandbox' }))).json().balance, i * 1000);
  assert.equal((await buy(shop.signed({ transactionId: 't3', environment: 'Sandbox' }))).statusCode, 200);
  assert.equal((await buy(shop.signed({ transactionId: 't4', environment: 'Sandbox' }))).statusCode, 403);
});
