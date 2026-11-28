import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config.ts';
import type { Store, User } from '../store.ts';
import { seal, unseal, verifyToken } from '../crypto.ts';
import { normalPhone, sendSms, xml } from '../sight/at.ts';
import { monoBalance, monoExchange, monoTransactions, monoUnlink, type Mono } from './mono.ts';
import { changeLock, defaultLock, effectiveLock, findBills, goalPlan, mergeTxns, needsSecondYes, parseAlert, strangeCharges, weekSpeech, weekSummary, type Flag, type Goal, type Lock, type Txn } from './pure.ts';

// Money care: Kin watches over the person's own bank account (read-only through Mono, or from
// bank alerts on the phone), explains the week, warns about strange charges, keeps savings goals,
// and runs the safety lock: big sends need a second yes from someone the person trusts.
// Kin never holds money and never moves it from here.

type Deps = { config: Config; store: Store; fetch: typeof fetch; auth: (req: FastifyRequest, reply: FastifyReply) => Promise<User | null> };

export type CareDoc = {
  monoSealed: string | null;
  balance: { amount: number; at: string } | null;
  txns: Txn[];
  goals: Goal[];
  lock: Lock;
  seenFlags: string[];
  lastSync: string | null;
};

export type Approval = {
  id: string;
  tokenHash: string;
  amount: number;
  to: string;
  codeHash: string;
  status: 'waiting' | 'yes' | 'no';
  createdAt: string;
  answeredAt: string | null;
};

const emptyCare = (): CareDoc => ({ monoSealed: null, balance: null, txns: [], goals: [], lock: defaultLock, seenFlags: [], lastSync: null });
const APPROVAL_TTL = 30 * 60_000;
const SYNC_EVERY = 10 * 60_000;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const ngn = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`;

export async function careRoutes(app: FastifyInstance, deps: Deps) {
  const { config, store, fetch: f, auth } = deps;
  const s = config.sight;
  const mono: Mono | null = s.mono ? { secret: s.mono.secret, f } : null;

  const load = async (id: string): Promise<CareDoc> => {
    const d = { ...emptyCare(), ...((await store.getDoc<CareDoc>(id, 'care')) ?? {}) };
    return { ...d, lock: effectiveLock(d.lock) };
  };
  const save = (id: string, d: CareDoc) => store.putDoc(id, 'care', d);
  const approvals = async (id: string) => (await store.getDoc<Approval[]>(id, 'approvals')) ?? [];

  async function sync(u: User, d: CareDoc, force = false): Promise<CareDoc> {
    if (!mono || !d.monoSealed) return d;
    if (!force && d.lastSync && Date.now() - Date.parse(d.lastSync) < SYNC_EVERY) return d;
    const acct = unseal(d.monoSealed, config.encryptionKey);
    const [bal, txns] = await Promise.all([monoBalance(mono, acct), monoTransactions(mono, acct)]);
    const next = { ...d, balance: { amount: bal.balance, at: new Date().toISOString() }, txns: mergeTxns(d.txns, txns), lastSync: new Date().toISOString() };
    await save(u.id, next);
    return next;
  }

  /** Flags on the last three days, judged against everything older. */
  const flagsOf = (d: CareDoc): Flag[] => {
    const cut = Date.now() - 3 * 86_400_000;
    const recent = d.txns.filter((x) => Date.parse(x.at) >= cut);
    const older = d.txns.filter((x) => Date.parse(x.at) < cut);
    return strangeCharges(recent, older).filter((fl) => !d.seenFlags.includes(`${fl.txnId}:${fl.why}`));
  };

  const view = (d: CareDoc) => {
    const week = weekSummary(d.txns);
    const lastAlertBal = d.txns.find((x) => x.balance != null)?.balance ?? null;
    return {
      linked: !!d.monoSealed,
      balance: d.balance?.amount ?? lastAlertBal,
      checkedAt: d.balance?.at ?? d.txns[0]?.at ?? null,
      week,
      weekSpeech: weekSpeech(week),
      flags: flagsOf(d),
      bills: findBills(d.txns),
      goals: d.goals.map((g) => ({ ...g, plan: goalPlan(g) })),
      lock: d.lock,
      recent: d.txns.slice(0, 20),
    };
  };

  app.get('/care/status', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    return { bank: !!mono, publicKey: s.mono?.publicKey ?? null, linked: !!d.monoSealed, sms: !!s.at };
  });

  app.post<{ Body: { code?: string } }>('/care/link', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!mono) return reply.code(503).send({ error: 'bank_not_ready', missing: ['MONO_SECRET_KEY'] });
    const code = String(req.body?.code ?? '').trim();
    if (!code) return reply.code(400).send({ error: 'no_code' });
    try {
      const id = await monoExchange(mono, code);
      const d = await sync(u, { ...(await load(u.id)), monoSealed: seal(id, config.encryptionKey), lastSync: null }, true);
      return view(d);
    } catch (e) {
      req.log.warn({ err: (e as Error).message }, 'mono link failed');
      return reply.code(502).send({ error: 'bank_link_failed' });
    }
  });

  app.delete('/care/link', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    if (mono && d.monoSealed) await monoUnlink(mono, unseal(d.monoSealed, config.encryptionKey));
    await save(u.id, { ...d, monoSealed: null, balance: null, txns: d.txns.filter((x) => x.source === 'alert'), lastSync: null });
    return { ok: true };
  });

  app.get<{ Querystring: { refresh?: string } }>('/care/summary', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    let d = await load(u.id);
    try {
      d = await sync(u, d, req.query.refresh === '1');
    } catch (e) {
      req.log.warn({ err: (e as Error).message }, 'mono sync failed');
    }
    return view(d);
  });

  /** A bank alert the phone heard (SMS or bank app notification). */
  app.post<{ Body: { text?: string; at?: string } }>('/care/alert', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const text = String(req.body?.text ?? '').slice(0, 1000);
    const when = req.body?.at && !Number.isNaN(Date.parse(req.body.at)) ? new Date(req.body.at) : new Date();
    const parsed = parseAlert(text, when);
    if (!parsed) return { ok: false };
    const txn: Txn = { ...parsed, id: `alert:${sha(`${text}|${when.toISOString().slice(0, 16)}`).slice(0, 20)}` };
    const d = await load(u.id);
    const next = { ...d, txns: mergeTxns(d.txns, [txn]) };
    await save(u.id, next);
    const flags = flagsOf(next).filter((fl) => fl.txnId === txn.id);
    const speech = flags[0]?.speech ?? `${ngn(txn.amount)} ${txn.type === 'debit' ? 'went out' : 'came in'}${txn.narration ? `, ${txn.narration}` : ''}.${txn.balance != null ? ` Your balance is ${ngn(txn.balance)}.` : ''}`;
    return { ok: true, txn, flags, speech };
  });

  app.post<{ Body: { ids?: string[] } }>('/care/flags/seen', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    const ids = (req.body?.ids ?? []).map(String).slice(0, 50);
    await save(u.id, { ...d, seenFlags: [...new Set([...d.seenFlags, ...ids])].slice(-300) });
    return { ok: true };
  });

  app.put<{ Body: { goals?: Goal[] } }>('/care/goals', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const list = (req.body?.goals ?? []).slice(0, 12).map((g) => ({
      id: String(g.id ?? randomBytes(6).toString('hex')).slice(0, 40),
      name: String(g.name ?? 'Savings').slice(0, 60),
      target: Math.max(100, Math.min(100_000_000, Math.round(Number(g.target) || 0))),
      saved: Math.max(0, Math.round(Number(g.saved) || 0)),
      by: g.by && !Number.isNaN(Date.parse(g.by)) ? new Date(g.by).toISOString() : null,
      createdAt: g.createdAt && !Number.isNaN(Date.parse(g.createdAt)) ? new Date(g.createdAt).toISOString() : new Date().toISOString(),
    }));
    const d = await load(u.id);
    await save(u.id, { ...d, goals: list });
    return { goals: list.map((g) => ({ ...g, plan: goalPlan(g) })) };
  });

  app.put<{ Body: Partial<Lock> }>('/care/lock', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    const b = req.body ?? {};
    const phone = b.trusted ? normalPhone(b.trusted.phone) : null;
    if (b.trusted && !phone) return reply.code(400).send({ error: 'bad_phone' });
    const want = {
      on: b.on ?? d.lock.on,
      above: Math.max(1000, Math.min(5_000_000, Math.round(Number(b.above ?? d.lock.above)))),
      trusted: b.trusted === null ? null : b.trusted && phone ? { name: String(b.trusted.name ?? '').slice(0, 40) || 'Trusted person', phone } : d.lock.trusted,
    };
    if (want.on && !want.trusted) return reply.code(400).send({ error: 'needs_trusted_person' });
    const { lock, waits } = changeLock(d.lock, want);
    if (waits && s.at && d.lock.trusted) await sendSms(s.at, [d.lock.trusted.phone], `${u.name || 'Your friend'} asked Kin to loosen their money safety lock. It changes in 24 hours. If that sounds wrong, call them now.`, f).catch(() => []);
    await save(u.id, { ...d, lock });
    return { lock, waitsUntil: waits ? lock.pendingAt : null };
  });

  // ---- The second yes

  /** Whether a send (by its review token) needs, and has, the trusted person's yes. */
  async function secondYes(userId: string, token: string, amount: number): Promise<'not_needed' | 'yes' | 'waiting' | 'no' | 'missing'> {
    const d = await load(userId);
    if (!needsSecondYes(d.lock, amount)) return 'not_needed';
    const a = (await approvals(userId)).find((x) => x.tokenHash === sha(token) && Date.now() - Date.parse(x.createdAt) < APPROVAL_TTL);
    return a ? (a.status === 'yes' ? 'yes' : a.status) : 'missing';
  }

  app.post<{ Body: { token?: string } }>('/care/approval', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const token = String(req.body?.token ?? '');
    const c = verifyToken<{ kind: string; sub: string; amount: number; name: string }>(token, config.jwtSecret);
    if (!c || c.kind !== 'sight-send' || c.sub !== u.id) return reply.code(400).send({ error: 'expired' });
    const d = await load(u.id);
    if (!needsSecondYes(d.lock, c.amount)) return { needed: false };
    if (!s.at) return reply.code(503).send({ error: 'sms_not_ready', missing: ['AT_USERNAME', 'AT_API_KEY'] });
    const list = await approvals(u.id);
    const already = list.find((x) => x.tokenHash === sha(token));
    if (already) return { needed: true, id: already.id, status: already.status };
    const code = randomBytes(9).toString('base64url');
    const id = `${u.id}.${randomBytes(8).toString('hex')}`;
    const a: Approval = { id, tokenHash: sha(token), amount: c.amount, to: c.name, codeHash: sha(code), status: 'waiting', createdAt: new Date().toISOString(), answeredAt: null };
    await store.putDoc(u.id, 'approvals', [a, ...list.filter((x) => Date.now() - Date.parse(x.createdAt) < APPROVAL_TTL)].slice(0, 20));
    const link = `${config.publicUrl}/care/yes/${encodeURIComponent(id)}?c=${code}`;
    const who = u.name || 'Your friend';
    await sendSms(s.at, [d.lock.trusted!.phone], `${who} wants to send ${ngn(c.amount)} to ${c.name} with Kin. Only say yes if you know about it: ${link}`, f).catch(() => []);
    return { needed: true, id, status: 'waiting', trusted: d.lock.trusted!.name };
  });

  app.get<{ Params: { id: string } }>('/care/approval/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const a = (await approvals(u.id)).find((x) => x.id === req.params.id);
    if (!a) return reply.code(404).send({ error: 'not_found' });
    return { status: Date.now() - Date.parse(a.createdAt) > APPROVAL_TTL && a.status === 'waiting' ? 'expired' : a.status };
  });

  const findPublic = async (id: string, code: string) => {
    const userId = id.split('.')[0];
    if (!/^[0-9a-f-]{36}$/.test(userId)) return null;
    const list = await approvals(userId);
    const a = list.find((x) => x.id === id);
    if (!a) return null;
    const want = Buffer.from(a.codeHash, 'hex');
    const got = Buffer.from(sha(code), 'hex');
    if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
    return { userId, list, a };
  };

  // The trusted person's page. Opening it changes nothing (link previews are safe); the buttons do.
  app.get<{ Params: { id: string }; Querystring: { c?: string } }>('/care/yes/:id', async (req, reply) => {
    const hit = await findPublic(req.params.id, String(req.query.c ?? ''));
    reply.type('text/html; charset=utf-8');
    if (!hit) return page('This link is not valid any more.', '');
    const { a } = hit;
    if (a.status !== 'waiting') return page(a.status === 'yes' ? 'You said yes. Thank you.' : 'You said no. The money was not sent.', '');
    if (Date.now() - Date.parse(a.createdAt) > APPROVAL_TTL) return page('This ask has run out of time. Nothing was sent.', '');
    const body = `<p>Someone who trusts you wants to send <b>${xml(ngn(a.amount))}</b> to <b>${xml(a.to)}</b> with Kin.</p><p>Only say yes if you know about this send. If it feels wrong, say no and call them.</p>
<button id="y" style="background:#FFC857">Yes, let it go</button><button id="n" style="background:#FF8A80">No, stop it</button><p id="m"></p>
<script>for(const [b,yes] of [['y',true],['n',false]])document.getElementById(b).onclick=async()=>{const r=await fetch(location.pathname+location.search,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({yes})});document.getElementById('m').textContent=r.ok?(yes?'Thank you. The send can go now.':'Stopped. Nothing was sent.'):'Something went wrong. Please call them.';document.getElementById('y').remove();document.getElementById('n').remove();};</script>`;
    return page('A second yes for a money send', body);
  });

  app.post<{ Params: { id: string }; Querystring: { c?: string }; Body: { yes?: boolean } }>('/care/yes/:id', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const hit = await findPublic(req.params.id, String(req.query.c ?? ''));
    if (!hit) return reply.code(404).send({ error: 'not_found' });
    const { userId, list, a } = hit;
    if (a.status !== 'waiting' || Date.now() - Date.parse(a.createdAt) > APPROVAL_TTL) return reply.code(409).send({ error: 'closed' });
    const next = list.map((x) => (x.id === a.id ? { ...x, status: req.body?.yes === true ? ('yes' as const) : ('no' as const), answeredAt: new Date().toISOString() } : x));
    await store.putDoc(userId, 'approvals', next);
    return { ok: true };
  });

  return { secondYes };
}

function page(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kin</title>
<style>body{font-family:system-ui,sans-serif;background:#2B2466;color:#FFF6E8;max-width:480px;margin:auto;padding:28px;font-size:19px;line-height:1.5}button{display:block;width:100%;min-height:64px;border:0;border-radius:32px;margin:14px 0;font-size:21px;font-weight:700;color:#1F1747}</style></head>
<body><h1>${xml(title)}</h1>${body}</body></html>`;
}
