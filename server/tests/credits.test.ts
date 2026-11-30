import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync, randomBytes, createVerify } from 'node:crypto';
import { buildApp } from '../src/app.ts';
import { memoryStore } from '../src/store.ts';
import { sightConfig, type Config } from '../src/config.ts';
import { chargeFor, serviceAccountAssertion, usdCost } from '../src/credits.ts';
import { relaxed } from '../src/billing.ts';
import { priceFor, roundFor, subunits } from '../src/money.ts';

process.env.NODE_ENV = 'test';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });

const config: Config = {
  port: 0,
  publicUrl: 'https://api.test',
  jwtSecret: 'x'.repeat(40),
  encryptionKey: randomBytes(32).toString('hex'),
  databaseUrl: null,
  google: null,
  appScheme: 'kin',
  credits: {
    anthropicKey: 'sk-owner',
    model: 'claude-sonnet-5-5',
    markup: 3,
    ngnPerUsd: 1600,
    paystackSecret: 'sk_test_paystack',
    paystackCurrencies: ['NGN'],
    flutterwave: null,
    play: { packageName: 'com.bolaji.kin', serviceAccount: { client_email: 'kin@play.iam', private_key: privateKey } },
  },
  sight: sightConfig(),
};

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

function fakeWorld() {
  const calls: { url: string; init?: RequestInit }[] = [];
  const paystack = new Map<string, { status: string; amount: number; currency: string; metadata: object }>();
  const flw = new Map<string, { status: string; amount: number; currency: string; tx_ref: string }>();
  const f: typeof fetch = async (url, init) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u.startsWith('https://api.anthropic.com/v1/messages')) {
      const body = JSON.parse(String(init?.body));
      // Pretend the API refuses strict tools, like a too-big tool list does.
      if (body.tools?.some((t: { strict?: boolean }) => t.strict)) return json({ type: 'error', error: { type: 'invalid_request_error', message: 'too many strict tools' } }, 400);
      return json({ id: 'msg', model: body.model, content: [{ type: 'text', text: 'Hi!' }], stop_reason: 'end_turn', usage: { input_tokens: 2000, output_tokens: 500 } });
    }
    if (u === 'https://api.paystack.co/transaction/initialize') {
      const b = JSON.parse(String(init?.body));
      paystack.set(b.reference, { status: 'success', amount: b.amount, currency: b.currency, metadata: b.metadata });
      return json({ status: true, data: { authorization_url: `https://checkout.paystack.com/${b.reference}` } });
    }
    if (u.startsWith('https://api.paystack.co/transaction/verify/')) {
      const ref = decodeURIComponent(u.split('/').pop()!);
      const t = paystack.get(ref);
      return t ? json({ data: t }) : json({ status: false }, 404);
    }
    if (u === 'https://api.flutterwave.com/v3/payments') {
      const b = JSON.parse(String(init?.body));
      flw.set(b.tx_ref, { status: 'successful', amount: b.amount, currency: b.currency, tx_ref: b.tx_ref });
      return json({ status: 'success', data: { link: `https://checkout.flutterwave.com/pay/${b.tx_ref}` } });
    }
    if (u.startsWith('https://api.flutterwave.com/v3/transactions/verify_by_reference')) {
      const t = flw.get(new URL(u).searchParams.get('tx_ref')!);
      return t ? json({ status: 'success', data: t }) : json({ status: 'error', message: 'No transaction was found' }, 400);
    }
    if (u === 'https://open.er-api.com/v6/latest/NGN') return json({ result: 'success', rates: { NGN: 1, USD: 0.000625, CNY: 0.0045, SAR: 0.00234, JPY: 0.0951 } });
    if (u === 'https://oauth2.googleapis.com/token') return json({ access_token: 'play-access', expires_in: 3600 });
    if (u.includes('androidpublisher') && u.endsWith(':consume')) return json({});
    if (u.includes('androidpublisher')) return u.includes('tokens/good') ? json({ purchaseState: 0, consumptionState: 0, orderId: 'GPA.1' }) : json({ purchaseState: 1 });
    return json({}, 404);
  };
  return { f, calls, paystack, flw };
}

async function setup(over: Partial<Config['credits']> = {}) {
  const world = fakeWorld();
  const store = memoryStore();
  const app = await buildApp({ config: { ...config, credits: { ...config.credits, ...over } }, store, fetch: world.f });
  const reg = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'ada@example.com', password: 'password123', name: 'Ada' } });
  const h = { authorization: `Bearer ${reg.json().token}` };
  return { app, store, h, world, userId: reg.json().user.id as string };
}

test('cost follows Anthropic prices and the markup', () => {
  assert.equal(usdCost('claude-sonnet-5-5', { input_tokens: 1_000_000 }), 2);
  assert.equal(usdCost('claude-sonnet-5-5', { output_tokens: 1_000_000, server_tool_use: { web_search_requests: 2 } }), 10.02);
  assert.equal(usdCost('something-new', { input_tokens: 1_000_000 }), 4, 'unknown models charge the top price');
  // 2000 in + 500 out on Sonnet = $0.009 -> x1600 x3 = ₦43.2
  assert.equal(chargeFor('claude-sonnet-5-5', { input_tokens: 2000, output_tokens: 500 }, { ngnPerUsd: 1600, markup: 3 }), 43200);
});

test('no credits, no answer', async () => {
  const { app, h, world } = await setup();
  const r = await app.inject({ method: 'POST', url: '/claude/v1/messages?beta=true', headers: h, payload: { model: 'x', max_tokens: 10, messages: [{ role: 'user', content: 'hi' }] } });
  assert.equal(r.statusCode, 402);
  assert.equal(r.json().error.type, 'out_of_credits');
  assert.equal(world.calls.length, 0);
});

test('paystack purchase adds credits once, and answers spend them', async () => {
  const { app, h, world } = await setup();
  const start = await app.inject({ method: 'POST', url: '/credits/paystack/start', headers: h, payload: { pack: 'medium' } });
  assert.equal(start.statusCode, 200);
  const { reference, url } = start.json();
  assert.match(url, /checkout\.paystack\.com/);
  const init = JSON.parse(String(world.calls.at(-1)!.init!.body));
  assert.equal(init.amount, 250000);

  const done = await app.inject({ method: 'GET', url: `/credits/paystack/done?reference=${reference}` });
  assert.equal(done.headers.location, 'kin://credits?ok=1');
  // The webhook for the same payment must not add credits twice.
  const raw = JSON.stringify({ event: 'charge.success', data: { reference } });
  const sig = createHmac('sha512', 'sk_test_paystack').update(raw).digest('hex');
  const hook = await app.inject({ method: 'POST', url: '/credits/paystack/webhook', headers: { 'content-type': 'application/json', 'x-paystack-signature': sig }, payload: raw });
  assert.equal(hook.statusCode, 200);
  assert.equal((await app.inject({ method: 'GET', url: '/credits', headers: h })).json().balance, 2750);

  const ask = await app.inject({ method: 'POST', url: '/claude/v1/messages?beta=true', headers: { ...h, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'b1' }, payload: { model: 'claude-opus-5-5', max_tokens: 99999, messages: [{ role: 'user', content: 'hi' }] } });
  assert.equal(ask.statusCode, 200);
  assert.equal(ask.json().content[0].text, 'Hi!');
  const sent = world.calls.at(-1)!;
  const sentBody = JSON.parse(String(sent.init!.body));
  assert.equal(sentBody.model, 'claude-sonnet-5-5', 'credits always use the chosen model');
  assert.equal(sentBody.max_tokens, 16000);
  assert.equal((sent.init!.headers as Record<string, string>)['x-api-key'], 'sk-owner');
  assert.equal((sent.init!.headers as Record<string, string>)['anthropic-beta'], 'b1');
  assert.equal(ask.headers['x-kin-credits'], String(2750 - 44));
});

test('forged paystack webhooks are ignored', async () => {
  const { app } = await setup();
  const r = await app.inject({ method: 'POST', url: '/credits/paystack/webhook', headers: { 'content-type': 'application/json', 'x-paystack-signature': 'nope' }, payload: '{"event":"charge.success"}' });
  assert.equal(r.statusCode, 401);
});

test('a payment for the wrong amount adds nothing', async () => {
  const { app, h, world } = await setup();
  const { reference } = (await app.inject({ method: 'POST', url: '/credits/paystack/start', headers: h, payload: { pack: 'small' } })).json();
  world.paystack.get(reference)!.amount = 100;
  const done = await app.inject({ method: 'GET', url: `/credits/paystack/done?reference=${reference}` });
  assert.equal(done.headers.location, 'kin://credits?ok=0');
  assert.equal((await app.inject({ method: 'GET', url: '/credits', headers: h })).json().balance, 0);
});

const FLW = { secret: 'FLWSECK_TEST-x', secretHash: 'kin-hash', currencies: ['NGN', 'USD'] };

test('flutterwave purchase adds credits once, from the redirect or the webhook', async () => {
  const { app, h, world } = await setup({ flutterwave: FLW });
  const info = (await app.inject({ method: 'GET', url: '/credits?via=flutterwave', headers: h })).json();
  assert.equal(info.flutterwave, true);
  assert.equal(info.via, 'flutterwave');
  const start = await app.inject({ method: 'POST', url: '/credits/flutterwave/start', headers: h, payload: { pack: 'medium' } });
  assert.equal(start.statusCode, 200);
  const { reference, url } = start.json();
  assert.match(url, /checkout\.flutterwave\.com/);
  const init = JSON.parse(String(world.calls.at(-1)!.init!.body));
  assert.deepEqual([init.amount, init.currency, init.customer.email], [2500, 'NGN', 'ada@example.com']);

  // The redirect's own "status" is never trusted: the server asks Flutterwave itself.
  const done = await app.inject({ method: 'GET', url: `/credits/flutterwave/done?status=successful&tx_ref=${reference}` });
  assert.equal(done.headers.location, 'kin://credits?ok=1');
  const raw = JSON.stringify({ event: 'charge.completed', data: { tx_ref: reference, status: 'successful' } });
  assert.equal((await app.inject({ method: 'POST', url: '/credits/flutterwave/webhook', headers: { 'content-type': 'application/json', 'verif-hash': 'nope' }, payload: raw })).statusCode, 401);
  const signed = createHmac('sha256', 'kin-hash').update(raw).digest('base64');
  assert.equal((await app.inject({ method: 'POST', url: '/credits/flutterwave/webhook', headers: { 'content-type': 'application/json', 'flutterwave-signature': signed }, payload: raw })).statusCode, 200);
  assert.equal((await app.inject({ method: 'POST', url: '/credits/flutterwave/webhook', headers: { 'content-type': 'application/json', 'verif-hash': 'kin-hash' }, payload: raw })).statusCode, 200);
  const check = (await app.inject({ method: 'GET', url: `/credits/flutterwave/check?reference=${reference}`, headers: h })).json();
  assert.deepEqual(check, { result: 'ok', balance: 2750 });
});

test('flutterwave: wrong amounts and made-up references add nothing', async () => {
  const { app, h, world } = await setup({ flutterwave: FLW });
  const { reference } = (await app.inject({ method: 'POST', url: '/credits/flutterwave/start', headers: h, payload: { pack: 'small' } })).json();
  world.flw.get(reference)!.amount = 10;
  assert.equal((await app.inject({ method: 'GET', url: `/credits/flutterwave/done?tx_ref=${reference}` })).headers.location, 'kin://credits?ok=0');
  // Changing the pack in the reference breaks its signature.
  const forged = reference.replace('_small_', '_large_');
  world.flw.set(forged, { status: 'successful', amount: 1000, currency: 'NGN', tx_ref: forged });
  assert.equal((await app.inject({ method: 'GET', url: `/credits/flutterwave/done?tx_ref=${forged}` })).headers.location, 'kin://credits?ok=0');
  assert.equal((await app.inject({ method: 'GET', url: '/credits', headers: h })).json().balance, 0);
});

test('flutterwave charges dollars when they are on, and checks the dollar amount', async () => {
  const { app, h, world } = await setup({ flutterwave: FLW });
  const { reference } = (await app.inject({ method: 'POST', url: '/credits/flutterwave/start', headers: h, payload: { pack: 'small', currency: 'USD' } })).json();
  const t = world.flw.get(reference)!;
  assert.deepEqual([t.currency, t.amount], ['USD', 0.63]);
  assert.equal((await app.inject({ method: 'GET', url: `/credits/flutterwave/done?tx_ref=${reference}` })).headers.location, 'kin://credits?ok=1');
});

test('without flutterwave keys its routes say so', async () => {
  const { app, h } = await setup();
  assert.equal((await app.inject({ method: 'POST', url: '/credits/flutterwave/start', headers: h, payload: { pack: 'small' } })).statusCode, 503);
  assert.equal((await app.inject({ method: 'POST', url: '/credits/flutterwave/webhook', headers: { 'content-type': 'application/json' }, payload: '{}' })).statusCode, 503);
});

test('google play purchases are checked, credited once and consumed', async () => {
  const { app, h, world } = await setup();
  const bad = await app.inject({ method: 'POST', url: '/credits/play', headers: h, payload: { productId: 'kin_credits_small', purchaseToken: 'refunded' } });
  assert.equal(bad.statusCode, 400);
  const ok = await app.inject({ method: 'POST', url: '/credits/play', headers: h, payload: { productId: 'kin_credits_small', purchaseToken: 'good' } });
  assert.equal(ok.json().balance, 1000);
  assert.ok(world.calls.some((c) => c.url.endsWith(':consume')));
  const again = await app.inject({ method: 'POST', url: '/credits/play', headers: h, payload: { productId: 'kin_credits_small', purchaseToken: 'good' } });
  assert.equal(again.json().balance, 1000);
});

test('the play service account assertion is a valid RS256 token', () => {
  const t = serviceAccountAssertion({ client_email: 'kin@play.iam', private_key: privateKey }, 1000);
  const [head, body, sig] = t.split('.');
  assert.equal(JSON.parse(Buffer.from(body, 'base64url').toString()).iss, 'kin@play.iam');
  assert.ok(createVerify('RSA-SHA256').update(`${head}.${body}`).verify(publicKey, Buffer.from(sig, 'base64url')));
});

test('credits are off until the owner key is set', async () => {
  const { app, h, store, userId } = await setup({ anthropicKey: null });
  await store.addCredits(userId, 'gift', 100_000, 'test');
  const r = await app.inject({ method: 'POST', url: '/claude/v1/messages', headers: h, payload: { messages: [] } });
  assert.equal(r.statusCode, 503);
  assert.equal((await app.inject({ method: 'GET', url: '/credits', headers: h })).json().ready, false);
});

test('a refused request is tried once more without strict tools or old thinking', async () => {
  const { app, h, store, userId, world } = await setup();
  await store.addCredits(userId, 'gift', 100_000, 'test');
  const payload = {
    messages: [
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: [{ type: 'thinking', thinking: 'x', signature: 's' }, { type: 'text', text: 'hey' }] },
      { role: 'user', content: 'and?' },
    ],
    tools: [{ name: 'a', strict: true, input_schema: { type: 'object' } }],
  };
  const r = await app.inject({ method: 'POST', url: '/claude/v1/messages', headers: h, payload });
  assert.equal(r.statusCode, 200);
  const last = JSON.parse(String(world.calls.at(-1)!.init!.body));
  assert.equal(last.tools[0].strict, undefined);
  assert.deepEqual(last.messages[1].content, [{ type: 'text', text: 'hey' }]);
});

test('relaxed keeps an assistant turn that is only thinking', () => {
  const b = relaxed({ messages: [{ role: 'assistant', content: [{ type: 'thinking', thinking: 'x' }] }] });
  assert.equal((b.messages as { content: unknown[] }[])[0].content.length, 1);
});

test('prices show in the buyer\'s currency, honest about what Paystack charges', async () => {
  const { app, h } = await setup();
  const r = (await app.inject({ method: 'GET', url: '/credits?currency=SAR', headers: h })).json();
  assert.equal(r.currency, 'SAR');
  const small = r.packs.find((p: { id: string }) => p.id === 'small');
  // Naira is the only currency switched on, so Paystack charges ₦1,000 and SAR is a guide.
  assert.deepEqual(small.price, { currency: 'NGN', amount: 1000 });
  assert.deepEqual(small.local, { currency: 'SAR', amount: 2.34 });
  const ng = (await app.inject({ method: 'GET', url: '/credits?currency=NGN', headers: h })).json();
  assert.equal(ng.packs[0].local, null);
  const pub = (await app.inject({ method: 'GET', url: '/credits/prices?currency=CNY' })).json();
  assert.deepEqual(pub.packs[0].local, { currency: 'CNY', amount: 4.5 });
  const junk = (await app.inject({ method: 'GET', url: '/credits/prices?currency=<b>' })).json();
  assert.equal(junk.currency, 'NGN');
});

test('with dollars switched on, buyers abroad pay in dollars and get their credits', async () => {
  const { app, h, world } = await setup({ paystackCurrencies: ['NGN', 'USD'] });
  const r = (await app.inject({ method: 'GET', url: '/credits?currency=CNY', headers: h })).json();
  assert.deepEqual(r.packs[0].price, { currency: 'USD', amount: 0.63 });
  assert.deepEqual(r.packs[0].local, { currency: 'CNY', amount: 4.5 });
  const { reference } = (await app.inject({ method: 'POST', url: '/credits/paystack/start', headers: h, payload: { pack: 'small', currency: 'USD' } })).json();
  const t = world.paystack.get(reference)!;
  assert.equal(t.currency, 'USD');
  assert.equal(t.amount, 63);
  const done = await app.inject({ method: 'GET', url: `/credits/paystack/done?reference=${reference}` });
  assert.equal(done.headers.location, 'kin://credits?ok=1');
  assert.equal((await app.inject({ method: 'GET', url: '/credits', headers: h })).json().balance, 1000);
  // A dollar payment that comes back as a different amount is refused.
  const { reference: ref2 } = (await app.inject({ method: 'POST', url: '/credits/paystack/start', headers: h, payload: { pack: 'small', currency: 'USD' } })).json();
  world.paystack.get(ref2)!.amount = 1;
  assert.equal((await app.inject({ method: 'GET', url: `/credits/paystack/done?reference=${ref2}` })).headers.location, 'kin://credits?ok=0');
});

test('converted prices round the way each currency is written', () => {
  assert.equal(roundFor('USD', 0.6251), 0.63);
  assert.equal(roundFor('JPY', 95.1), 96);
  assert.equal(subunits({ currency: 'USD', amount: 0.63 }), 63);
  assert.equal(subunits({ currency: 'JPY', amount: 96 }), 96);
  assert.deepEqual(priceFor(1000, 'USD', ['NGN', 'USD'], { USD: 0.000625 }), { charge: { currency: 'USD', amount: 0.63 }, local: null });
  assert.deepEqual(priceFor(1000, 'XYZ', ['NGN'], { USD: 0.000625 }), { charge: { currency: 'NGN', amount: 1000 }, local: null });
});
