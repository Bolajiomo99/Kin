import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { buildApp } from '../src/app.ts';
import { memoryStore, type SightSend } from '../src/store.ts';
import { sightConfig, type Config } from '../src/config.ts';
import { feesFor } from '../src/sight/money.ts';

process.env.NODE_ENV = 'test';

// Money someone paid must always end up in one of two places: with the person they sent it to,
// or back on their own card. Never both, never neither.

const json = (b: object, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const KEY = 'sk_test_x';

const config = (): Config => ({
  port: 0,
  publicUrl: 'https://api.test',
  jwtSecret: 'x'.repeat(40),
  encryptionKey: randomBytes(32).toString('hex'),
  databaseUrl: null,
  google: { clientId: 'cid', clientSecret: 'csec' },
  appScheme: 'kin',
  credits: { anthropicKey: null, model: 'claude-sonnet-5-5', markup: 3, ngnPerUsd: 1600, paystackSecret: KEY, paystackCurrencies: ['NGN'], play: null },
  sight: sightConfig({}),
});

async function world(send: Partial<SightSend> = {}) {
  /** What Paystack does: the reply to a new transfer, and what it says about it afterwards. */
  const bank = { transfer: 'pending', state: 'none', paid: true, refund: 'ok' as 'ok' | 'down', transfers: 0, refunds: 0 };
  const f: typeof fetch = async (url) => {
    const u = String(url);
    if (u.includes('/transaction/verify/')) return json({ status: true, data: { status: bank.paid ? 'success' : 'abandoned', amount: feesFor(5000).total * 100, authorization: {} } });
    if (u.includes('/transferrecipient')) return json({ status: true, data: { recipient_code: 'RCP' } });
    if (u.includes('/transfer/verify/')) return bank.state === 'none' ? json({ status: false, message: 'Transfer not found' }, 404) : bank.state === 'down' ? json({}, 502) : json({ status: true, data: { status: bank.state } });
    if (u.endsWith('/transfer')) {
      if (bank.transfer === 'low') return json({ status: false, message: 'Your balance is not enough to fulfil this request' }, 400);
      bank.transfers++;
      bank.state = bank.transfer;
      return json({ status: true, data: { status: bank.transfer } });
    }
    if (u.endsWith('/refund')) {
      if (bank.refund === 'down') throw new Error('network');
      bank.refunds++;
      return json({ status: true, data: { status: 'pending' } });
    }
    return json({});
  };
  const store = memoryStore();
  const app = await buildApp({ config: config(), store, fetch: f });
  const reg = (await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'ada@example.com', password: 'password123', name: 'Ada' } })).json();
  const h = { authorization: `Bearer ${reg.token}` };
  const me = (await app.inject({ method: 'GET', url: '/me', headers: h })).json();
  const ref = 'sight_test-1';
  await store.createSend({ ref, userId: me.id, amountNgn: 5000, payee: '044:0123456789', payeeName: 'NGOZI', status: 'waiting', detail: null, createdAt: new Date(), ...send });
  const status = async () => (await app.inject({ method: 'GET', url: `/sight/money/status?ref=${ref}`, headers: h })).json().status as string;
  const hook = async (event: string, data: object = { reference: ref }) => {
    const raw = JSON.stringify({ event, data });
    const sig = createHmac('sha512', KEY).update(raw).digest('hex');
    return (await app.inject({ method: 'POST', url: '/credits/paystack/webhook', headers: { 'content-type': 'application/json', 'x-paystack-signature': sig }, payload: raw })).statusCode;
  };
  return { bank, status, hook, ref, store };
}

test('a transfer the bank turns down goes back to the card, once', async () => {
  const { bank, status, hook, ref } = await world();
  assert.equal(await status(), 'sent');
  bank.state = 'failed';
  assert.equal(await hook('transfer.failed'), 200);
  assert.equal(await hook('transfer.reversed'), 200);
  assert.equal(await status(), 'refunding');
  assert.equal(bank.refunds, 1);
  assert.equal(await hook('refund.processed', { transaction_reference: ref }), 200);
  assert.equal(await status(), 'refunded');
  assert.equal(bank.transfers, 1);
});

test('a failed message for a transfer that really went is not believed', async () => {
  const { bank, status, hook } = await world();
  await status();
  bank.state = 'success';
  await hook('transfer.failed');
  assert.equal(await status(), 'sent');
  assert.equal(bank.refunds, 0);
});

test('when Paystack cannot say what happened, nothing moves and it asks again', async () => {
  const { bank, status, hook } = await world();
  await status();
  bank.state = 'down';
  assert.equal(await hook('transfer.failed'), 500);
  assert.equal(await status(), 'sent');
  assert.equal(bank.refunds, 0);
});

test("Kin's balance is low: it tries again, and gives the money back after two hours", async () => {
  const fresh = await world();
  fresh.bank.transfer = 'low';
  assert.equal(await fresh.status(), 'sending');
  fresh.bank.transfer = 'success';
  assert.equal(await fresh.status(), 'sent');
  assert.equal(fresh.bank.refunds, 0);

  const old = await world({ createdAt: new Date(Date.now() - 3 * 3600_000) });
  old.bank.transfer = 'low';
  assert.equal(await old.status(), 'refunding');
  old.bank.transfer = 'success';
  assert.equal(await old.status(), 'refunding', 'a send that is being refunded can never go out');
  assert.equal(old.bank.transfers, 0);
});

test('a refund that could not be asked for is asked for again', async () => {
  const { bank, status, hook } = await world();
  await status();
  bank.state = 'failed';
  bank.refund = 'down';
  await hook('transfer.failed');
  assert.equal(bank.refunds, 0);
  bank.refund = 'ok';
  assert.equal(await status(), 'refunding');
  assert.equal(await status(), 'refunding');
  assert.equal(bank.refunds, 1);
});

test('a card we thought was declined but was charged gets its money back', async () => {
  const { bank, status, hook } = await world({ status: 'failed', detail: 'timeout' });
  await hook('charge.success');
  assert.equal(await status(), 'refunding');
  assert.equal(bank.refunds, 1);
  assert.equal(bank.transfers, 0);
});

test('asking many times at once still sends once', async () => {
  const { bank, status, hook } = await world();
  await Promise.all([status(), hook('charge.success'), status(), hook('charge.success')]);
  assert.equal(bank.transfers, 1);
  assert.equal(await status(), 'sent');
});
