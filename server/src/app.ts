import type { VoiceEngine } from './sight/voiceid.ts';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import type { Config } from './config.ts';
import type { Store, User } from './store.ts';
import { checkPassword, hashPassword, seal, signToken, unseal, verifyToken } from './crypto.ts';
import { creditRoutes } from './billing.ts';
import { sightRoutes } from './sight/routes.ts';
import { careRoutes } from './care/routes.ts';
import { jobRoutes } from './jobs/routes.ts';
import { hashToken, laptopRoutes } from './laptop/routes.ts';

// Kin's server does four things: accounts, backing up the fox, Google sign-in for Gmail/Calendar,
// and Kin credits (buying packs and relaying Claude answers for people without their own key).
// It never sees the user's own Claude key or memories, and it doesn't store chats.

const SESSION_TTL = 60 * 60 * 24 * 90; // 90 days
const GOOGLE_SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.events',
];
const MAX_SNAPSHOT = 256 * 1024;

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

type Deps = { config: Config; store: Store; fetch?: typeof fetch; voiceEngine?: VoiceEngine };

export async function buildApp({ config, store, fetch: fetchImpl = fetch, voiceEngine }: Deps) {
  const app = Fastify({ logger: process.env.NODE_ENV === 'test' ? false : { level: 'info' }, bodyLimit: MAX_SNAPSHOT + 4096, trustProxy: true });
  // The app sends Content-Type: application/json even on bodyless POSTs; treat an empty body as {}.
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = String(body).trim();
    if (!text) return done(null, {});
    try {
      done(null, JSON.parse(text));
    } catch {
      const err = Object.assign(new Error('bad_json'), { statusCode: 400 });
      done(err, undefined);
    }
  });
  await app.register(cors, { origin: false });
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' });

  const publicUser = (u: User) => ({ id: u.id, email: u.email, name: u.name });
  const session = (u: User) => signToken({ sub: u.id, kind: 'session' }, config.jwtSecret, SESSION_TTL);

  async function userOf(req: FastifyRequest): Promise<User | null> {
    const h = req.headers.authorization ?? '';
    const p = h.startsWith('Bearer ') ? verifyToken<{ sub: string; kind: string }>(h.slice(7), config.jwtSecret) : null;
    return p?.kind === 'session' ? store.userById(p.sub) : null;
  }

  async function auth(req: FastifyRequest, reply: FastifyReply): Promise<User | null> {
    const user = await userOf(req);
    if (!user) {
      reply.code(401).send({ error: 'unauthorized' });
      return null;
    }
    return user;
  }

  app.get('/health', async () => ({ ok: true }));

  const strict = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };

  app.post<{ Body: { email?: string; password?: string; name?: string } }>('/auth/register', strict, async (req, reply) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const name = String(req.body?.name ?? '').trim().slice(0, 60);
    if (!EMAIL.test(email)) return reply.code(400).send({ error: 'bad_email' });
    if (password.length < 8 || password.length > 200) return reply.code(400).send({ error: 'weak_password' });
    const user = await store.createUser({ email, name, password: await hashPassword(password) });
    if (!user) return reply.code(409).send({ error: 'email_taken' });
    return reply.code(201).send({ token: session(user), user: publicUser(user) });
  });

  app.post<{ Body: { email?: string; password?: string } }>('/auth/login', strict, async (req, reply) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const user = await store.userByEmail(email);
    // Same answer whether the email exists or not.
    if (!user || !(await checkPassword(String(req.body?.password ?? ''), user.password))) return reply.code(401).send({ error: 'bad_login' });
    return { token: session(user), user: publicUser(user) };
  });

  app.get('/me', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const g = await store.getGoogle(u.id);
    return { ...publicUser(u), google: g ? { email: g.email } : null };
  });

  app.delete('/me', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    await store.deleteUser(u.id);
    return reply.code(204).send();
  });

  app.get('/kin', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    return (await store.getKin(u.id)) ?? null;
  });

  app.put<{ Body: unknown }>('/kin', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const body = req.body as { pet?: unknown; settings?: unknown } | null;
    if (!body || typeof body !== 'object' || typeof body.pet !== 'object' || typeof body.settings !== 'object') return reply.code(400).send({ error: 'bad_snapshot' });
    await store.putKin(u.id, body);
    return { ok: true };
  });

  // ---- Google sign-in (Gmail + Calendar). The refresh token stays here, sealed; the app only gets short access tokens.

  app.post('/oauth/google/link', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!config.google) return reply.code(503).send({ error: 'google_not_configured' });
    const state = signToken({ sub: u.id, kind: 'google-state' }, config.jwtSecret, 600);
    const q = new URLSearchParams({
      client_id: config.google.clientId,
      redirect_uri: `${config.publicUrl}/oauth/google/callback`,
      response_type: 'code',
      scope: GOOGLE_SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });
    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` };
  });

  app.get<{ Querystring: { code?: string; state?: string; error?: string } }>('/oauth/google/callback', async (req, reply) => {
    const back = (ok: boolean, reason?: string) => reply.redirect(`${config.appScheme}://oauth?provider=google&ok=${ok ? 1 : 0}${reason ? `&reason=${encodeURIComponent(reason)}` : ''}`);
    const st = verifyToken<{ sub: string; kind: string }>(req.query.state ?? '', config.jwtSecret);
    if (!st || st.kind !== 'google-state' || !config.google) return back(false, 'expired');
    if (req.query.error || !req.query.code) return back(false, req.query.error ?? 'cancelled');
    const r = await fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code: req.query.code, client_id: config.google.clientId, client_secret: config.google.clientSecret, redirect_uri: `${config.publicUrl}/oauth/google/callback`, grant_type: 'authorization_code' }),
    });
    const tok = (await r.json().catch(() => ({}))) as { refresh_token?: string; access_token?: string };
    if (!r.ok || !tok.refresh_token) return back(false, 'exchange_failed');
    let email: string | null = null;
    try {
      const info = await fetchImpl('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tok.access_token}` } });
      email = ((await info.json()) as { email?: string }).email ?? null;
    } catch {}
    await store.putGoogle(st.sub, seal(tok.refresh_token, config.encryptionKey), email);
    return back(true);
  });

  app.post('/oauth/google/token', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const g = await store.getGoogle(u.id);
    if (!g || !config.google) return reply.code(404).send({ error: 'not_linked' });
    const r = await fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ refresh_token: unseal(g.refresh, config.encryptionKey), client_id: config.google.clientId, client_secret: config.google.clientSecret, grant_type: 'refresh_token' }),
    });
    const tok = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
    if (!r.ok || !tok.access_token) {
      // Revoked from the Google side: forget the link so the app can ask again.
      if (tok.error === 'invalid_grant') await store.deleteGoogle(u.id);
      return reply.code(502).send({ error: tok.error === 'invalid_grant' ? 'relink' : 'google_error' });
    }
    return { access_token: tok.access_token, expires_in: tok.expires_in ?? 3600, email: g.email };
  });

  app.delete('/oauth/google', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const g = await store.getGoogle(u.id);
    if (g) {
      await fetchImpl(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(unseal(g.refresh, config.encryptionKey))}`, { method: 'POST' }).catch(() => {});
      await store.deleteGoogle(u.id);
    }
    return reply.code(204).send();
  });

  const care = await careRoutes(app, { config, store, fetch: fetchImpl, auth });
  await jobRoutes(app, { config, store, fetch: fetchImpl, auth });
  const sight = await sightRoutes(app, { config, store, fetch: fetchImpl, auth, userOf, voiceEngine, secondYes: care.secondYes });
  await laptopRoutes(app, { store, auth });
  // A linked laptop answers with the same Kin credits as its owner's phone (for screen tasks there).
  const userOrLaptop = async (req: FastifyRequest, reply: FastifyReply): Promise<User | null> => {
    const h = req.headers.authorization ?? '';
    if (h.startsWith('Bearer kd_')) {
      const d = await store.deviceByToken(hashToken(h.slice(7)));
      const user = d ? await store.userById(d.userId) : null;
      if (!user) reply.code(401).send({ error: 'unauthorized' });
      return user;
    }
    return auth(req, reply);
  };
  await creditRoutes(app, { config, store, fetch: fetchImpl, auth: userOrLaptop, onSightCharge: sight.onCharge, onSightTransfer: sight.onTransfer, onSightRefund: sight.onRefund });

  return app;
}
