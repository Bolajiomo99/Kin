import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { buildApp } from '../src/app.ts';
import { memoryStore } from '../src/store.ts';
import { sightConfig, type Config } from '../src/config.ts';
import { checkScam } from '../src/sight/scam.ts';
import { alertsFor, shape, type Hour } from '../src/sight/weather.ts';
import { normalPhone } from '../src/sight/at.ts';
import { feesFor } from '../src/sight/money.ts';
import { flutterwaveFees } from '../src/sight/flutterwave.ts';

process.env.NODE_ENV = 'test';

const json = (b: object, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

function makeConfig(env: Record<string, string> = {}, paystack: string | null = null, flutterwave: string | null = null): Config {
  return {
    port: 0,
    publicUrl: 'https://api.test',
    jwtSecret: 'x'.repeat(40),
    encryptionKey: randomBytes(32).toString('hex'),
    databaseUrl: null,
    google: { clientId: 'cid', clientSecret: 'csec' },
    appScheme: 'kin',
    credits: { anthropicKey: null, model: 'claude-sonnet-5-5', markup: 3, ngnPerUsd: 1600, paystackSecret: paystack, paystackCurrencies: ['NGN'], flutterwave: flutterwave ? { secret: flutterwave, secretHash: 'kin-hash', currencies: ['NGN'] } : null, play: null },
    sight: sightConfig(env),
  };
}

const AT = { AT_USERNAME: 'sandbox', AT_API_KEY: 'k', AT_USSD_CODE: '*384*1234#', AT_VOICE_NUMBER: '+2347000000000' };

/** Pretend Africa's Talking and Paystack, recording what was asked of them. */
function fakeWorld() {
  const calls: { url: string; body: string }[] = [];
  const transfers = new Set<string>();
  const f: typeof fetch = async (url, init) => {
    const u = String(url);
    const body = String(init?.body ?? '');
    calls.push({ url: u, body });
    if (u.includes('/version1/messaging')) {
      const to = new URLSearchParams(body).get('to')!.split(',');
      return json({ SMSMessageData: { Recipients: to.map((n) => ({ number: n, status: 'Success', statusCode: 101 })) } });
    }
    if (u.startsWith('https://api.flutterwave.com/v3/')) {
      const path = u.slice('https://api.flutterwave.com/v3'.length);
      if (path === '/banks/NG') return json({ status: 'success', data: [{ id: 1, code: '044', name: 'Access Bank' }] });
      if (path === '/accounts/resolve') return JSON.parse(body).account_number === '0123456789' ? json({ status: 'success', data: { account_name: 'NGOZI OKAFOR' } }) : json({ status: 'error', message: 'Sorry, recipient account could not be validated' }, 400);
      if (path === '/payments') return json({ status: 'success', data: { link: 'https://checkout.flutterwave.com/pay/abc' } });
      if (path.startsWith('/transactions/verify_by_reference')) {
        const ref = new URL(u).searchParams.get('tx_ref');
        return json({ status: 'success', data: { status: 'successful', tx_ref: ref, currency: 'NGN', amount: flutterwaveFees(5000).total, card: { token: 'flw-t-1' } } });
      }
      if (path === '/tokenized-charges') return json({ status: 'success', data: { status: 'successful' } });
      if (path === '/transfers') {
        const ref = JSON.parse(body).reference;
        if (transfers.has(ref)) return json({ status: 'error', message: 'Transfer reference already exists' }, 400);
        transfers.add(ref);
        return json({ status: 'success', data: { id: 7, status: 'NEW' } });
      }
    }
    if (u.includes('/bank/resolve')) return u.includes('0123456789') ? json({ status: true, data: { account_name: 'NGOZI OKAFOR' } }) : json({ status: false, message: 'Could not resolve' }, 422);
    if (u.includes('/transaction/initialize')) return json({ status: true, data: { authorization_url: 'https://checkout.paystack.com/abc' } });
    if (u.includes('/transaction/verify/')) {
      const ref = decodeURIComponent(u.split('/').pop()!);
      const total = feesFor(5000).total * 100;
      return json({ status: true, data: { status: 'success', amount: total, reference: ref, authorization: { authorization_code: 'AUTH_x', reusable: true } } });
    }
    if (u.includes('/transferrecipient')) return json({ status: true, data: { recipient_code: 'RCP_1' } });
    if (u.endsWith('/transfer')) {
      const ref = JSON.parse(body).reference;
      if (transfers.has(ref)) return json({ status: false, message: 'Duplicate reference' }, 400);
      transfers.add(ref);
      return json({ status: true, data: { status: 'pending' } });
    }
    return json({});
  };
  return { f, calls, transfers };
}

async function setup(config = makeConfig(AT)) {
  const world = fakeWorld();
  const app = await buildApp({ config, store: memoryStore(), fetch: world.f });
  const reg = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'ada@example.com', password: 'password123', name: 'Ada' } });
  return { app, world, h: { authorization: `Bearer ${reg.json().token}` } };
}

const form = (o: Record<string, string>) => ({ payload: new URLSearchParams(o).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });

test('phone numbers are read the Nigerian way', () => {
  assert.equal(normalPhone('0803 123 4567'), '+2348031234567');
  assert.equal(normalPhone('2348031234567'), '+2348031234567');
  assert.equal(normalPhone('+44 7700 900123'), '+447700900123');
  assert.equal(normalPhone('hello'), null);
});

test('scam check flags code requests and lets bank alerts through', () => {
  assert.equal(checkScam('Your account has been blocked. Send the OTP we sent you to customer care immediately').risk, 'high');
  assert.equal(checkScam('Credit Alert! Acct: 01**89 Amt: NGN5,000.00 Avail Bal: NGN12,300.00').risk, 'low');
  assert.equal(checkScam('See you at church tomorrow').risk, 'low');
});

test('weather speaks heavy rain and heat', () => {
  const now = new Date('2026-11-24T10:00:00Z');
  const hours: Hour[] = [0, 1, 2].map((i) => ({ time: new Date(now.getTime() + i * 3600_000), temperature: 35, humidity: 70, windKmh: 10, precipitation: i === 1 ? 8 : 0, condition: i === 1 ? 'heavy_rain' : 'cloudy' }));
  const kinds = alertsFor(hours, now).map((a) => a.kind);
  assert.ok(kinds.includes('heavy_rain'));
  assert.ok(kinds.includes('heat'));
  assert.ok(shape(hours, now, 'test').speech.length > 10);
});

test('fees cover Paystack card and transfer costs', () => {
  const f = feesFor(5000);
  assert.equal(f.transfer, 10);
  assert.ok(f.total > 5010);
  assert.ok(f.total - 5010 <= 2000);
});

test('caregivers, phone line linking and SOS by text', async () => {
  const { app, world, h } = await setup();
  assert.equal((await app.inject({ method: 'PUT', url: '/sight/caregivers', headers: h, payload: { caregivers: [{ name: 'Mum', phone: 'abc' }] } })).statusCode, 400);
  const cg = await app.inject({ method: 'PUT', url: '/sight/caregivers', headers: h, payload: { caregivers: [{ name: 'Mum', phone: '08031234567' }] } });
  assert.equal(cg.json().caregivers[0].phone, '+2348031234567');
  assert.equal((await app.inject({ method: 'PUT', url: '/sight/phone', headers: h, payload: { phone: '08099990000', pin: '1234' } })).json().error, 'weak_pin');
  assert.equal((await app.inject({ method: 'PUT', url: '/sight/phone', headers: h, payload: { phone: '08099990000', pin: '4071' } })).statusCode, 200);

  const sos = await app.inject({ method: 'POST', url: '/sight/sos', headers: h, payload: { lat: 6.5, lon: 3.4, kind: 'fall' } });
  assert.equal(sos.statusCode, 200);
  assert.deepEqual(sos.json().sent, [{ to: '+2348031234567', ok: true }]);
  const sms = world.calls.find((c) => c.url.includes('messaging'))!;
  assert.match(new URLSearchParams(sms.body).get('message')!, /FALL from Ada.*maps\.google\.com/);

  // USSD from the linked number
  assert.match((await app.inject({ method: 'POST', url: '/sight/ussd', ...form({ phoneNumber: '+2348099990000', text: '' }) })).body, /^CON Kin Sight/);
  assert.match((await app.inject({ method: 'POST', url: '/sight/ussd', ...form({ phoneNumber: '+2348099990000', text: '1*1' }) })).body, /^END SOS sent to 1 person/);
  assert.match((await app.inject({ method: 'POST', url: '/sight/ussd', ...form({ phoneNumber: '+2348011112222', text: '' }) })).body, /not linked/);

  // Voice line asks for the PIN, then gives the menu
  const call = (digits?: string) => app.inject({ method: 'POST', url: '/sight/voice', ...form({ sessionId: 's1', callerNumber: '+2348099990000', isActive: '1', direction: 'Inbound', ...(digits ? { dtmfDigits: digits } : {}) }) });
  assert.match((await call()).body, /type your Kin PIN/);
  assert.match((await call('0000')).body, /didn't match/);
  assert.match((await call('4071')).body, /Press 1 for SOS/);
});

test('callback key guards the phone line when set', async () => {
  const { app } = await setup(makeConfig({ ...AT, SIGHT_CALLBACK_KEY: 'secret' }));
  assert.equal((await app.inject({ method: 'POST', url: '/sight/ussd', ...form({ phoneNumber: '+2348099990000', text: '' }) })).statusCode, 401);
  assert.equal((await app.inject({ method: 'POST', url: '/sight/ussd?k=secret', ...form({ phoneNumber: '+2348099990000', text: '' }) })).statusCode, 200);
});

test('SOS without Africa\'s Talking tells the app to text from the phone', async () => {
  const { app, h } = await setup(makeConfig());
  await app.inject({ method: 'PUT', url: '/sight/caregivers', headers: h, payload: { caregivers: [{ name: 'Mum', phone: '08031234567' }] } });
  const r = await app.inject({ method: 'POST', url: '/sight/sos', headers: h, payload: {} });
  assert.equal(r.statusCode, 503);
  assert.equal(r.json().error, 'sms_not_ready');
});

test('money: read back the name, prove it, pay once, send once', async () => {
  const { app, world, h } = await setup(makeConfig(AT, 'sk_test_x'));
  assert.equal((await app.inject({ method: 'POST', url: '/sight/money/review', headers: h, payload: { bankCode: '044', account: '9999999999', amount: 5000 } })).statusCode, 404);
  // A new person is capped at ₦10,000
  assert.equal((await app.inject({ method: 'POST', url: '/sight/money/review', headers: h, payload: { bankCode: '044', account: '0123456789', amount: 20000 } })).json().error, 'new_payee_limit');

  const rev = (await app.inject({ method: 'POST', url: '/sight/money/review', headers: h, payload: { bankCode: '044', bankName: 'Access Bank', account: '0123456789', amount: 5000 } })).json();
  assert.equal(rev.name, 'NGOZI OKAFOR');
  assert.match(rev.speech, /5,000 naira to NGOZI OKAFOR at Access Bank/);

  assert.equal((await app.inject({ method: 'POST', url: '/sight/money/send', headers: h, payload: { token: rev.token } })).json().error, 'needs_proof');
  const first = (await app.inject({ method: 'POST', url: '/sight/money/send', headers: h, payload: { token: rev.token, proof: { method: 'fingerprint' } } })).json();
  assert.equal(first.status, 'waiting');
  assert.ok(first.payUrl);

  // Paystack says paid: the status check sends it on, and asking again never sends twice.
  const st = (await app.inject({ method: 'GET', url: `/sight/money/status?ref=${first.ref}`, headers: h })).json();
  assert.equal(st.status, 'sent');
  const again = (await app.inject({ method: 'POST', url: '/sight/money/send', headers: h, payload: { token: rev.token, proof: { method: 'fingerprint' } } })).json();
  assert.equal(again.status, 'sent');
  assert.equal(world.calls.filter((c) => c.url.endsWith('/transfer')).length, 1);

  const prof = (await app.inject({ method: 'GET', url: '/sight/profile', headers: h })).json();
  assert.equal(prof.savedCard, true);
});

test('money through Flutterwave: same steps, and the saved card pays next time with no screen', async () => {
  const { createHmac } = await import('node:crypto');
  const { app, world, h } = await setup(makeConfig(AT, 'sk_test_x', 'FLWSECK_TEST-x'));
  assert.equal((await app.inject({ method: 'GET', url: '/sight/status', headers: h })).json().moneyBy, 'flutterwave');
  assert.deepEqual((await app.inject({ method: 'GET', url: '/sight/banks', headers: h })).json().banks, [{ name: 'Access Bank', code: '044' }]);
  const review = async () => (await app.inject({ method: 'POST', url: '/sight/money/review', headers: h, payload: { bankCode: '044', bankName: 'Access Bank', account: '0123456789', amount: 5000 } })).json();
  const rev = await review();
  assert.equal(rev.name, 'NGOZI OKAFOR');
  assert.equal(rev.fees.total, flutterwaveFees(5000).total);

  const first = (await app.inject({ method: 'POST', url: '/sight/money/send', headers: h, payload: { token: rev.token, proof: { method: 'fingerprint' } } })).json();
  assert.equal(first.status, 'waiting');
  assert.match(first.payUrl, /flutterwave/);
  assert.match(first.ref, /^sight_fw_/);
  // Flutterwave brings the person back with ?tx_ref=, and the money goes on exactly once.
  const back = await app.inject({ method: 'GET', url: `/sight/money/done?status=successful&tx_ref=${first.ref}` });
  assert.equal(back.headers.location, `kin://sight/money?ref=${encodeURIComponent(first.ref)}`);
  assert.equal((await app.inject({ method: 'GET', url: `/sight/money/status?ref=${first.ref}`, headers: h })).json().status, 'sent');
  assert.equal(world.calls.filter((c) => c.url.endsWith('/v3/transfers')).length, 1);
  const t = JSON.parse(world.calls.find((c) => c.url.endsWith('/v3/transfers'))!.body);
  assert.deepEqual([t.account_bank, t.account_number, t.amount, t.reference], ['044', '0123456789', 5000, first.ref]);

  // Second time: the saved Flutterwave card is charged, no card page.
  const second = (await app.inject({ method: 'POST', url: '/sight/money/send', headers: h, payload: { token: (await review()).token, proof: { method: 'fingerprint' } } })).json();
  assert.equal(second.status, 'sent');
  assert.equal(second.payUrl, undefined);
  assert.equal(JSON.parse(world.calls.find((c) => c.url.endsWith('/tokenized-charges'))!.body).token, 'flw-t-1');

  // Flutterwave's transfer webhook can say a transfer failed after all.
  const raw = JSON.stringify({ event: 'transfer.completed', data: { reference: second.ref, status: 'FAILED' } });
  const sig = createHmac('sha256', 'kin-hash').update(raw).digest('base64');
  assert.equal((await app.inject({ method: 'POST', url: '/credits/flutterwave/webhook', headers: { 'content-type': 'application/json', 'flutterwave-signature': sig }, payload: raw })).statusCode, 200);
  const after = (await app.inject({ method: 'GET', url: `/sight/money/status?ref=${second.ref}`, headers: h })).json();
  assert.deepEqual(after, { status: 'failed', detail: 'transfer_failed_after_payment' });
});

test('SIGHT_MONEY_PROVIDER keeps Paystack when asked', async () => {
  const { app, h } = await setup(makeConfig({ ...AT, SIGHT_MONEY_PROVIDER: 'paystack' }, 'sk_test_x', 'FLWSECK_TEST-x'));
  assert.equal((await app.inject({ method: 'GET', url: '/sight/status', headers: h })).json().moneyBy, 'paystack');
});

test('Flutterwave fees cover its card and transfer costs', () => {
  const f = flutterwaveFees(5000);
  assert.equal(f.transfer, 11);
  assert.ok(f.card >= Math.ceil(f.total * 0.014) - 1);
  assert.equal(flutterwaveFees(1_000_000).card, 2000);
});

test('Kin Sight answers cost less than Kin answers', async () => {
  const world = fakeWorld();
  const f: typeof fetch = async (url, init) => (String(url).includes('anthropic') ? json({ model: 'claude-sonnet-5-5', usage: { input_tokens: 100000, output_tokens: 20000 }, content: [] }) : world.f(url, init));
  const config = makeConfig();
  config.credits.anthropicKey = 'sk-ant-x';
  const store = memoryStore();
  const app = await buildApp({ config, store, fetch: f });
  const reg = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'b@example.com', password: 'password123', name: 'B' } });
  const h = { authorization: `Bearer ${reg.json().token}` };
  const me = (await app.inject({ method: 'GET', url: '/me', headers: h })).json();
  await store.addCredits(me.id, 'gift', 100000 * 1000, 'test');
  const ask = async (mode?: string) => {
    const before = await store.credits(me.id);
    await app.inject({ method: 'POST', url: '/claude/v1/messages', headers: { ...h, ...(mode ? { 'x-kin-mode': mode } : {}) }, payload: { messages: [{ role: 'user', content: 'hi' }] } });
    return before - (await store.credits(me.id));
  };
  const kin = await ask();
  const sight = await ask('sight');
  assert.ok(kin > 0 && sight > 0);
  assert.ok(sight < kin / 2);
});

test('face check: enrol once from Smile ID, then each check must match that face', async () => {
  const { createHmac } = await import('node:crypto');
  const env = { SMILE_PARTNER_ID: '1234', SMILE_API_KEY: 'smile-key', SMILE_ENV: 'sandbox' };
  const f: typeof fetch = async (url) => (String(url).endsWith('/v3/token') ? json({ token: 'jwt-1' }) : json({}));
  const app = await buildApp({ config: makeConfig(env), store: memoryStore(), fetch: f });
  const reg = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'face@example.com', password: 'password123', name: 'Bisi' } });
  const h = { authorization: `Bearer ${reg.json().token}` };
  const smile = (jobId: string, user: string, status: string, sig?: string) => {
    const ts = new Date().toISOString();
    const good = createHmac('sha256', 'smile-key').update(ts + '1234' + 'sid_request').digest('base64');
    return app.inject({ method: 'POST', url: '/sight/face/callback', headers: { 'response-timestamp': ts, 'response-signature': sig ?? good, 'smileid-job-id': jobId, 'user-id': user }, payload: { status } });
  };

  const s1 = (await app.inject({ method: 'POST', url: '/sight/face/start', headers: h })).json();
  assert.equal(s1.mode, 'enrol');
  assert.equal(s1.token, 'jwt-1');
  assert.equal((await smile('job-1', 'user_A', 'clear', 'forged')).statusCode, 401);
  // The result can arrive before the phone says which job it sent.
  assert.equal((await smile('job-1', 'user_A', 'clear')).statusCode, 200);
  const sent = (await app.inject({ method: 'POST', url: '/sight/face/sent', headers: h, payload: { jobId: 'job-1', userId: 'user_A' } })).json();
  assert.equal(sent.pass, true);

  const s2 = (await app.inject({ method: 'POST', url: '/sight/face/start', headers: h })).json();
  assert.deepEqual([s2.mode, s2.userId], ['check', 'user_A']);
  await app.inject({ method: 'POST', url: '/sight/face/sent', headers: h, payload: { jobId: 'job-2', userId: 'user_A' } });
  await smile('job-2', 'user_B', 'clear');
  assert.equal((await app.inject({ method: 'GET', url: '/sight/face/result?job=job-2', headers: h })).json().pass, false, 'another face never passes');
  await app.inject({ method: 'POST', url: '/sight/face/sent', headers: h, payload: { jobId: 'job-3', userId: 'user_A' } });
  await smile('job-3', 'user_A', 'attention');
  assert.equal((await app.inject({ method: 'GET', url: '/sight/face/result?job=job-3', headers: h })).json().pass, false);
  await app.close();
});

test('voiceprint: learn the voice, then money by voice needs a check that passed', async () => {
  const env = { ...AT, PICOVOICE_ACCESS_KEY: 'pv-key' };
  const fed = new Map<string, number>();
  const voiceEngine = {
    enroll: (id: string, pcm: Int16Array) => {
      const n = (fed.get(id) ?? 0) + pcm.length;
      fed.set(id, n);
      return Math.min(100, (n / 96_000) * 100);
    },
    finish: (id: string) => ((fed.get(id) ?? 0) >= 96_000 ? new Uint8Array([7, 7, 7]) : null),
    cancel: (id: string) => void fed.delete(id),
    // Loud clips "sound like" the owner; quiet ones don't.
    score: (pcm: Int16Array, profile: Uint8Array) => (profile[0] === 7 && pcm[0] > 1000 ? 0.9 : 0.1),
  };
  const world = fakeWorld();
  const app = await buildApp({ config: makeConfig(env), store: memoryStore(), fetch: world.f, voiceEngine });
  const reg = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'voice@example.com', password: 'password123', name: 'Tayo' } });
  const h = { authorization: `Bearer ${reg.json().token}` };
  const clip = (loud: boolean, samples = 48_000) => Buffer.from(new Int16Array(samples).fill(loud ? 5000 : 10).buffer).toString('base64');

  assert.equal((await app.inject({ method: 'POST', url: '/sight/voiceprint/check', headers: h, payload: { pcm: clip(true) } })).json().error, 'no_voiceprint');
  assert.equal((await app.inject({ method: 'POST', url: '/sight/voiceprint/enroll', headers: h, payload: { pcm: clip(true) } })).json().percent, 50);
  const done = (await app.inject({ method: 'POST', url: '/sight/voiceprint/enroll', headers: h, payload: { pcm: clip(true) } })).json();
  assert.deepEqual(done, { percent: 100, saved: true });
  assert.equal((await app.inject({ method: 'GET', url: '/sight/profile', headers: h })).json().hasVoice, true);

  assert.equal((await app.inject({ method: 'POST', url: '/sight/voiceprint/check', headers: h, payload: { pcm: clip(true, 100) } })).json().error, 'bad_audio');
  const bad = (await app.inject({ method: 'POST', url: '/sight/voiceprint/check', headers: h, payload: { pcm: clip(false) } })).json();
  assert.equal(bad.pass, false);
  const good = (await app.inject({ method: 'POST', url: '/sight/voiceprint/check', headers: h, payload: { pcm: clip(true) } })).json();
  assert.equal(good.pass, true);
  await app.close();
});

test('safety lock: a big send waits for the trusted person, and loosening the lock waits a day', async () => {
  const { app, world, h } = await setup(makeConfig(AT, 'sk_test_x'));
  const lock = await app.inject({ method: 'PUT', url: '/care/lock', headers: h, payload: { on: true, above: 3000, trusted: { name: 'Tunde', phone: '08035550000' } } });
  assert.equal(lock.json().lock.on, true);
  const rev = (await app.inject({ method: 'POST', url: '/sight/money/review', headers: h, payload: { bankCode: '044', bankName: 'Access Bank', account: '0123456789', amount: 5000 } })).json();
  const blocked = await app.inject({ method: 'POST', url: '/sight/money/send', headers: h, payload: { token: rev.token, proof: { method: 'fingerprint' } } });
  assert.equal(blocked.statusCode, 403);
  assert.equal(blocked.json().error, 'second_yes_needed');
  const ask = (await app.inject({ method: 'POST', url: '/care/approval', headers: h, payload: { token: rev.token } })).json();
  assert.equal(ask.needed, true);
  const sms = world.calls.find((c) => c.url.includes('/version1/messaging') && c.body.includes('care%2Fyes'))!;
  const link = new URL(decodeURIComponent(/https%3A%2F%2F[^&]+/.exec(sms.body)![0]).split(' ')[0]);
  assert.equal(new URLSearchParams(sms.body).get('to'), '+2348035550000');
  const pageRes = await app.inject({ method: 'GET', url: `${link.pathname}${link.search}` });
  assert.match(pageRes.body, /second yes/);
  assert.equal((await app.inject({ method: 'GET', url: `/care/approval/${encodeURIComponent(ask.id)}`, headers: h })).json().status, 'waiting');
  assert.equal((await app.inject({ method: 'POST', url: `${link.pathname}?c=wrong`, payload: { yes: true } })).statusCode, 404);
  assert.equal((await app.inject({ method: 'POST', url: `${link.pathname}${link.search}`, payload: { yes: true } })).statusCode, 200);
  assert.equal((await app.inject({ method: 'GET', url: `/care/approval/${encodeURIComponent(ask.id)}`, headers: h })).json().status, 'yes');
  const sent = await app.inject({ method: 'POST', url: '/sight/money/send', headers: h, payload: { token: rev.token, proof: { method: 'fingerprint' } } });
  assert.equal(sent.statusCode, 200);
  // Turning the lock off doesn't happen at once.
  const off = (await app.inject({ method: 'PUT', url: '/care/lock', headers: h, payload: { on: false } })).json();
  assert.equal(off.lock.on, true);
  assert.ok(off.waitsUntil);
});

test('money care reads a bank alert and warns about a night-time charge', async () => {
  const { app, h } = await setup(makeConfig());
  const night = new Date(Date.now() - 86_400_000);
  night.setUTCHours(1, 14, 0, 0);
  const r = (await app.inject({ method: 'POST', url: '/care/alert', headers: h, payload: { text: 'Debit Alert! Amt: NGN25,000.00 Desc: QUICKPAY 0098 Bal: NGN54,750.00', at: night.toISOString() } })).json();
  assert.equal(r.ok, true);
  assert.equal(r.txn.amount, 25000);
  assert.match(r.speech, /Was that you/);
  const sum = (await app.inject({ method: 'GET', url: '/care/summary', headers: h })).json();
  assert.equal(sum.balance, 54750);
  assert.equal(sum.linked, false);
});
