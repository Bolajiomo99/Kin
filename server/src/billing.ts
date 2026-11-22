import { randomUUID, createHash } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from './config.ts';
import type { Store, User } from './store.ts';
import { MILLI, PACKS, chargeFor, packById, packByPlayProduct, paystackSignatureOk, serviceAccountAssertion } from './credits.ts';

// Kin credits: buying packs (Paystack on the website build, Google Play Billing on the Play build)
// and a relay to Claude that pays with the owner's key and takes credits for each answer.

type Deps = {
  config: Config;
  store: Store;
  fetch: typeof fetch;
  auth: (req: FastifyRequest, reply: FastifyReply) => Promise<User | null>;
};

const MIN_TO_ASK = 5 * MILLI; // don't start an answer with less than 5 credits left
const MAX_TOKENS = 16000;

export async function creditRoutes(app: FastifyInstance, { config, store, fetch: fetchImpl, auth }: Deps) {
  const c = config.credits;
  const balanceOf = async (id: string) => Math.floor((await store.credits(id)) / MILLI);

  app.get('/credits', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    return {
      balance: await balanceOf(u.id),
      packs: PACKS,
      ready: !!c.anthropicKey,
      paystack: !!c.paystackSecret,
      play: !!c.play,
    };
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

    let r: Response;
    try {
      r = await fetchImpl(`https://api.anthropic.com/v1/messages${q}`, { method: 'POST', headers, body: JSON.stringify(send) });
    } catch {
      return err(502, 'api_error', 'upstream_unreachable');
    }
    const data = (await r.json().catch(() => null)) as { model?: string; usage?: Parameters<typeof chargeFor>[1] } | null;
    if (!data) return err(502, 'api_error', 'bad_upstream_reply');
    if (r.ok && data.usage) {
      const cost = chargeFor(data.model ?? c.model, data.usage, c);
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
    const j = (await r.json().catch(() => null)) as { data?: { status?: string; amount?: number; currency?: string; metadata?: { user_id?: string; pack?: string } } } | null;
    const d = j?.data;
    if (!r.ok || !d) return 'bad';
    if (d.status !== 'success') return d.status === 'abandoned' || d.status === 'ongoing' || d.status === 'pending' ? 'pending' : 'bad';
    const pack = packById(String(d.metadata?.pack ?? ''));
    const user = d.metadata?.user_id ? await store.userById(String(d.metadata.user_id)) : null;
    if (!pack || !user || d.currency !== 'NGN' || d.amount !== pack.naira * 100) return 'bad';
    await store.addCredits(user.id, `paystack:${reference}`, pack.credits * MILLI, 'paystack');
    return 'ok';
  }

  app.post<{ Body: { pack?: string } }>('/credits/paystack/start', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!c.paystackSecret) return reply.code(503).send({ error: 'paystack_not_configured' });
    const pack = packById(String(req.body?.pack ?? ''));
    if (!pack) return reply.code(400).send({ error: 'bad_pack' });
    const reference = `kin_${randomUUID()}`;
    const r = await fetchImpl('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${c.paystackSecret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: u.email, amount: pack.naira * 100, currency: 'NGN', reference, callback_url: `${config.publicUrl}/credits/paystack/done`, metadata: { user_id: u.id, pack: pack.id } }),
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
      const ev = JSON.parse(raw.toString('utf8')) as { event?: string; data?: { reference?: string } };
      if (ev.event === 'charge.success' && ev.data?.reference) await settlePaystack(ev.data.reference).catch(() => {});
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
}
