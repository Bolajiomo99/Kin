import { randomUUID, createHash } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from './config.ts';
import { readApplePurchase } from './apple.ts';
import type { Store, User } from './store.ts';
import { MILLI, PACKS, chargeFor, packById, packByPlayProduct, paystackSignatureOk, serviceAccountAssertion } from './credits.ts';
import { isCurrency, priceFor, rateSource, subunits, type Rates } from './money.ts';

// Kin credits: buying packs (Paystack on the website build, Google Play Billing on the Play build,
// the App Store on iPhone)
// and a relay to Claude that pays with the owner's key and takes credits for each answer.

type Deps = {
  config: Config;
  store: Store;
  fetch: typeof fetch;
  auth: (req: FastifyRequest, reply: FastifyReply) => Promise<User | null>;
  rates?: Rates;
  onSightCharge?: (ref: string) => Promise<void>;
  onSightTransfer?: (ref: string) => Promise<void>;
  onSightRefund?: (ref: string, ok: boolean) => Promise<void>;
};

/**
 * The same request with tool schemas made non-strict and earlier thinking blocks left out.
 * Answers stay the same; the model just can't see its old private notes.
 */
export function relaxed(body: Record<string, unknown>): Record<string, unknown> {
  const tools = Array.isArray(body.tools) ? body.tools.map((t) => (t && typeof t === 'object' && 'strict' in t ? { ...(t as object), strict: undefined } : t)) : body.tools;
  const messages = Array.isArray(body.messages)
    ? body.messages.map((m: { role?: string; content?: unknown }) =>
        m && m.role === 'assistant' && Array.isArray(m.content)
          ? (() => {
              const content = (m.content as { type?: string }[]).filter((b) => b?.type !== 'thinking' && b?.type !== 'redacted_thinking');
              return content.length ? { ...m, content } : m;
            })()
          : m,
      )
    : body.messages;
  return JSON.parse(JSON.stringify({ ...body, tools, messages }));
}

const MIN_TO_ASK = 5 * MILLI; // don't start an answer with less than 5 credits left
const MAX_TOKENS = 16000;
const APPLE_TEST_BUYS = 3;

export async function creditRoutes(app: FastifyInstance, { config, store, fetch: fetchImpl, auth, rates = rateSource(fetchImpl), onSightCharge, onSightTransfer, onSightRefund }: Deps) {
  const c = config.credits;
  const balanceOf = async (id: string) => Math.floor((await store.credits(id)) / MILLI);
  const wantedOf = (q: unknown) => {
    const cur = String((q as { currency?: string })?.currency ?? 'NGN').toUpperCase();
    return isCurrency(cur) ? cur : 'NGN';
  };
  /** Packs with what Paystack will charge and, when that's another currency, the price in the buyer's. */
  const pricedPacks = async (wanted: string) => {
    const { rates: r, live } = await rates.get();
    return { live, packs: PACKS.map((p) => ({ ...p, ...(({ charge, local }) => ({ price: charge, local }))(priceFor(p.naira, wanted, c.paystackCurrencies, r)) })) };
  };

  app.get('/credits', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const wanted = wantedOf(req.query);
    const { packs, live } = await pricedPacks(wanted);
    return {
      balance: await balanceOf(u.id),
      packs,
      currency: wanted,
      liveRates: live,
      ready: !!c.anthropicKey,
      paystack: !!c.paystackSecret,
      play: !!c.play,
      apple: !!c.apple,
    };
  });

  // The same prices without signing in, for the website.
  app.get('/credits/prices', async (req, reply) => {
    const wanted = wantedOf(req.query);
    const { packs, live } = await pricedPacks(wanted);
    reply.header('cache-control', 'public, max-age=3600');
    reply.header('access-control-allow-origin', '*');
    return { currency: wanted, liveRates: live, charges: c.paystackCurrencies, packs: packs.map(({ id, naira, credits, price, local }) => ({ id, naira, credits, price, local })) };
  });

  // ---- Claude relay. The app points the Anthropic SDK here with its session token instead of a key.

  app.post<{ Body: Record<string, unknown> }>('/claude/v1/messages', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const err = (status: number, type: string, message: string) => reply.code(status).send({ type: 'error', error: { type, message } });
    if (!c.anthropicKey) return err(503, 'api_error', 'credits_not_ready');
    const body = req.body;
    if (!body || typeof body !== 'object' || !Array.isArray(body.messages)) return err(400, 'invalid_request_error', 'bad_request');
    if (body.stream) return err(400, 'invalid_request_error', 'streaming_not_supported');
    if ((await store.credits(u.id)) < MIN_TO_ASK) return err(402, 'out_of_credits', 'out_of_credits');

    const send = { ...body, model: c.model, max_tokens: Math.min(Number(body.max_tokens) || MAX_TOKENS, MAX_TOKENS) };
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-api-key': c.anthropicKey, 'anthropic-version': String(req.headers['anthropic-version'] ?? '2023-06-01') };
    const beta = req.headers['anthropic-beta'];
    if (beta) headers['anthropic-beta'] = String(beta);
    const q = (req.query as { beta?: string }).beta ? '?beta=true' : '';

    type Reply = { model?: string; usage?: Parameters<typeof chargeFor>[1]; error?: { message?: string } };
    const call = async (body: Record<string, unknown>) => {
      const res = await fetchImpl(`https://api.anthropic.com/v1/messages${q}`, { method: 'POST', headers, body: JSON.stringify(body) });
      return { res, json: (await res.json().catch(() => null)) as Reply | null };
    };
    let r: Response;
    let data: Reply | null;
    try {
      ({ res: r, json: data } = await call(send));
      // A request the API refuses is usually down to an older app version's history or tool list.
      // Log why, then try once more with the parts that most often cause it relaxed.
      if (r.status === 400) {
        req.log.warn({ upstream: data?.error?.message?.slice(0, 500) }, 'claude refused request');
        const retry = await call(relaxed(send));
        if (retry.res.ok) ({ res: r, json: data } = retry);
        else req.log.warn({ upstream: retry.json?.error?.message?.slice(0, 500) }, 'claude refused relaxed request');
      }
    } catch {
      return err(502, 'api_error', 'upstream_unreachable');
    }
    if (!data) return err(502, 'api_error', 'bad_upstream_reply');
    if (r.ok && data.usage) {
      // Kin Sight answers cost less: the price factor is set in SIGHT_PRICE_FACTOR (sponsors cover the rest).
      const sight = req.headers['x-kin-mode'] === 'sight';
      const cost = Math.max(1, Math.ceil(chargeFor(data.model ?? c.model, data.usage, c) * (sight ? config.sight.priceFactor : 1)));
      const left = await store.spendCredits(u.id, cost);
      reply.header('x-kin-credits', String(Math.floor(left / MILLI)));
    }
    // Our key's own auth problems are ours, not the user's.
    const status = r.status === 401 || r.status === 403 ? 503 : r.status;
    return reply.code(status).send(data);
  });

  // ---- Paystack (website build)

  async function settlePaystack(reference: string): Promise<'ok' | 'pending' | 'bad'> {
    if (!c.paystackSecret) return 'bad';
    const r = await fetchImpl(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, { headers: { Authorization: `Bearer ${c.paystackSecret}` } });
    const j = (await r.json().catch(() => null)) as { data?: { status?: string; amount?: number; currency?: string; metadata?: { user_id?: string; pack?: string; currency?: string; amount?: number } } } | null;
    const d = j?.data;
    if (r.status >= 500 || r.status === 429) throw new Error('paystack_unavailable');
    if (!r.ok || !d) return 'bad';
    if (d.status !== 'success') return d.status === 'abandoned' || d.status === 'ongoing' || d.status === 'pending' ? 'pending' : 'bad';
    const pack = packById(String(d.metadata?.pack ?? ''));
    const user = d.metadata?.user_id ? await store.userById(String(d.metadata.user_id)) : null;
    if (!pack || !user) return 'bad';
    // We set the currency and amount ourselves when the payment started; they must cover it.
    // Naira payments must also match the pack's naira price. The total can be higher when the
    // Paystack account passes its fee on to the buyer, but never lower.
    const currency = String(d.metadata?.currency ?? 'NGN');
    const amount = currency === 'NGN' ? pack.naira * 100 : Number(d.metadata?.amount);
    if (d.currency !== currency || !Number.isFinite(amount) || amount <= 0 || !(Number(d.amount) >= amount)) return 'bad';
    if (currency !== 'NGN' && !c.paystackCurrencies.includes(currency)) return 'bad';
    await store.addCredits(user.id, `paystack:${reference}`, pack.credits * MILLI, 'paystack');
    return 'ok';
  }

  app.post<{ Body: { pack?: string; currency?: string } }>('/credits/paystack/start', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!c.paystackSecret) return reply.code(503).send({ error: 'paystack_not_configured' });
    const pack = packById(String(req.body?.pack ?? ''));
    if (!pack) return reply.code(400).send({ error: 'bad_pack' });
    const reference = `kin_${randomUUID()}`;
    const { rates: r_ } = await rates.get();
    const { charge } = priceFor(pack.naira, wantedOf(req.body), c.paystackCurrencies, r_);
    const amount = subunits(charge);
    const r = await fetchImpl('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${c.paystackSecret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: u.email,
        amount,
        currency: charge.currency,
        reference,
        callback_url: `${config.publicUrl}/credits/paystack/done`,
        metadata: { user_id: u.id, pack: pack.id, currency: charge.currency, amount },
      }),
    });
    const j = (await r.json().catch(() => null)) as { data?: { authorization_url?: string } } | null;
    if (!r.ok || !j?.data?.authorization_url) return reply.code(502).send({ error: 'paystack_error' });
    return { url: j.data.authorization_url, reference };
  });

  // Paystack sends the buyer here after paying; we check with Paystack, then hand them back to the app.
  app.get<{ Querystring: { reference?: string; trxref?: string } }>('/credits/paystack/done', async (req, reply) => {
    const ref = req.query.reference ?? req.query.trxref ?? '';
    const result = ref ? await settlePaystack(ref).catch(() => 'bad' as const) : 'bad';
    return reply.redirect(`${config.appScheme}://credits?ok=${result === 'ok' ? 1 : 0}`);
  });

  // Paystack also tells us directly, in case the buyer closed the page early.
  await app.register(async (hook) => {
    hook.removeContentTypeParser('application/json');
    hook.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));
    hook.post('/credits/paystack/webhook', async (req, reply) => {
      if (!c.paystackSecret) return reply.code(503).send();
      const raw = req.body as Buffer;
      if (!paystackSignatureOk(raw, req.headers['x-paystack-signature'] as string | undefined, c.paystackSecret)) return reply.code(401).send();
      const ev = JSON.parse(raw.toString('utf8')) as { event?: string; data?: { reference?: string; transaction_reference?: string } };
      const ref = ev.data?.reference ?? '';
      // A refund names the payment it belongs to; everything else is known by its own reference.
      const paidRef = ev.data?.transaction_reference ?? ref;
      try {
        if (ev.event === 'charge.success' && ref.startsWith('sight_')) await onSightCharge?.(ref);
        else if (/^transfer\.(success|failed|reversed)$/.test(ev.event ?? '') && ref.startsWith('sight_')) await onSightTransfer?.(ref);
        else if ((ev.event === 'refund.processed' || ev.event === 'refund.failed') && paidRef.startsWith('sight_')) await onSightRefund?.(paidRef, ev.event === 'refund.processed');
      } catch (e) {
        req.log.warn({ err: e }, 'paystack webhook not settled');
        return reply.code(500).send();
      }
      if (ev.event === 'charge.success' && ref && !ref.startsWith('sight_')) {
        try {
          await settlePaystack(ref);
        } catch (e) {
          // Paystack tries again later when we don't answer 200, so a paid pack is never lost.
          req.log.warn({ err: e }, 'paystack webhook not settled');
          return reply.code(500).send();
        }
      }
      return reply.code(200).send();
    });
  });

  app.get<{ Querystring: { reference?: string } }>('/credits/paystack/check', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const result = req.query.reference ? await settlePaystack(req.query.reference).catch(() => 'bad' as const) : 'bad';
    return { result, balance: await balanceOf(u.id) };
  });

  // ---- Google Play Billing (Play Store build)

  let playToken: { value: string; until: number } | null = null;
  async function playAccess(): Promise<string> {
    if (playToken && playToken.until > Date.now() + 60_000) return playToken.value;
    const r = await fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: serviceAccountAssertion(c.play!.serviceAccount) }),
    });
    const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
    if (!r.ok || !j.access_token) throw new Error('play_auth');
    playToken = { value: j.access_token, until: Date.now() + (j.expires_in ?? 3600) * 1000 };
    return j.access_token;
  }

  app.post<{ Body: { productId?: string; purchaseToken?: string } }>('/credits/play', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!c.play) return reply.code(503).send({ error: 'play_not_configured' });
    const pack = packByPlayProduct(String(req.body?.productId ?? ''));
    const token = String(req.body?.purchaseToken ?? '');
    if (!pack || !token) return reply.code(400).send({ error: 'bad_purchase' });
    const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${c.play.packageName}/purchases/products/${pack.playProduct}/tokens/${encodeURIComponent(token)}`;
    let access: string;
    try {
      access = await playAccess();
    } catch {
      return reply.code(502).send({ error: 'play_error' });
    }
    const r = await fetchImpl(base, { headers: { Authorization: `Bearer ${access}` } });
    const p = (await r.json().catch(() => null)) as { purchaseState?: number; consumptionState?: number; orderId?: string } | null;
    if (!r.ok || !p || p.purchaseState !== 0) return reply.code(400).send({ error: 'not_paid' });
    const ref = `play:${createHash('sha256').update(token).digest('hex')}`;
    await store.addCredits(u.id, ref, pack.credits * MILLI, 'play');
    if (p.consumptionState === 0) await fetchImpl(`${base}:consume`, { method: 'POST', headers: { Authorization: `Bearer ${access}` } }).catch(() => {});
    return { balance: await balanceOf(u.id) };
  });

  // ---- App Store (iPhone).

  app.post<{ Body: { purchase?: string } }>('/credits/apple', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!c.apple) return reply.code(503).send({ error: 'apple_not_configured' });
    const p = readApplePurchase(String(req.body?.purchase ?? ''), c.apple);
    const pack = p && packByPlayProduct(p.productId);
    if (!p || !pack) return reply.code(400).send({ error: 'bad_purchase' });
    if (p.revoked) return reply.code(400).send({ error: 'not_paid' });
    // Apple's reviewers and TestFlight testers pay with pretend money. They get enough to try it, no more.
    const test = p.environment !== 'Production';
    if (test) {
      const used = (await store.getDoc<string[]>(u.id, 'apple_test')) ?? [];
      if (!used.includes(p.transactionId)) {
        if (used.length >= APPLE_TEST_BUYS) return reply.code(403).send({ error: 'test_limit' });
        await store.putDoc(u.id, 'apple_test', [...used, p.transactionId]);
      }
    }
    await store.addCredits(u.id, `apple:${test ? 'test:' : ''}${p.transactionId}`, pack.credits * p.quantity * MILLI, test ? 'apple_test' : 'apple');
    return { balance: await balanceOf(u.id) };
  });
}
