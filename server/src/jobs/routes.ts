import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config.ts';
import type { Store, User } from '../store.ts';
import { applyRoute, emptyProfile, jobSpeech, newApplication, scamCheck, scoreJob, step, type AppEvent, type Application, type Job, type JobProfile } from './pure.ts';

// The job helper's server side: finding jobs (Remotive for work from home, plus Jooble
// for Nigerian jobs once Kin has its key), remembering what the
// person has seen, and keeping each application's steps. Writing the CV and letter happens on the
// phone with Kin's brain; sending happens from the person's own Gmail, only after their yes.

type Deps = { config: Config; store: Store; fetch: typeof fetch; auth: (req: FastifyRequest, reply: FastifyReply) => Promise<User | null> };

export type Match = Job & { score: number; why: string[]; scam: string[]; foundAt: string };
type JobsDoc = { profile: JobProfile; matches: Match[]; seen: string[]; apps: Application[]; lastSearch: string | null };

const emptyJobs = (): JobsDoc => ({ profile: emptyProfile(), matches: [], seen: [], apps: [], lastSearch: null });
const clip = (s: unknown, n: number) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const list = (v: unknown, n = 12) => (Array.isArray(v) ? v.map((x) => clip(x, 60)).filter(Boolean).slice(0, n) : []);

export async function jooble(key: string, f: typeof fetch, keywords: string, location: string, page = 1): Promise<Job[]> {
  const r = await f(`https://jooble.org/api/${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ keywords, location, page: String(page), ResultOnPage: '30' }),
  });
  if (!r.ok) throw new Error(`jooble_${r.status}`);
  const j = (await r.json()) as { jobs?: Record<string, unknown>[] };
  return (j.jobs ?? []).map((x) => {
    const link = clip(x.link, 500);
    return {
      id: `jb:${clip(x.id, 40) || createHash('sha1').update(link).digest('hex').slice(0, 16)}`,
      title: clip(x.title, 120),
      company: clip(x.company, 80),
      location: clip(x.location, 80),
      salary: clip(x.salary, 60),
      snippet: clip(x.snippet, 900),
      link,
      source: clip(x.source, 60),
      updated: x.updated && !Number.isNaN(Date.parse(String(x.updated))) ? new Date(String(x.updated)).toISOString() : null,
      type: clip(x.type, 40),
    };
  });
}

const REMOTIVE = 'https://remotive.com/api/remote-jobs';
/** Places a remote job may say it takes people from that include Nigeria. */
const opensToNigeria = (place: string) => !place || /world ?wide|anywhere|global|africa|nigeria|emea/i.test(place);

/** Work-from-home jobs. Needs no key; Remotive asks to be named and linked, and called at most four times a day. */
export function remotive(f: typeof fetch, now: () => number = Date.now): () => Promise<Job[]> {
  let kept: { at: number; jobs: Job[] } | null = null;
  let asking: Promise<Job[]> | null = null;
  let failedAt = -Infinity;
  const ask = async () => {
    const r = await f(REMOTIVE, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`remotive_${r.status}`);
    const j = (await r.json()) as { jobs?: Record<string, unknown>[] };
    const jobs = (j.jobs ?? [])
      .filter((x) => opensToNigeria(String(x.candidate_required_location ?? '')))
      .map((x): Job => ({
        id: `rm:${clip(x.id, 40)}`,
        title: clip(x.title, 120),
        company: clip(x.company_name, 80),
        location: `Remote, ${clip(x.candidate_required_location, 60) || 'Worldwide'}`,
        salary: clip(x.salary, 60),
        snippet: clip(x.description, 900),
        link: clip(x.url, 500),
        source: 'Remotive',
        updated: x.publication_date && !Number.isNaN(Date.parse(String(x.publication_date))) ? new Date(String(x.publication_date)).toISOString() : null,
        type: clip(x.job_type, 40).replace(/_/g, ' '),
      }))
      .filter((x) => x.link.startsWith('https://remotive.com/'));
    kept = { at: now(), jobs };
    return jobs;
  };
  return async () => {
    if (kept && now() - kept.at < 6 * 3_600_000) return kept.jobs;
    if (now() - failedAt < 10 * 60_000) return kept?.jobs ?? Promise.reject(new Error('remotive_down'));
    asking ??= ask().finally(() => (asking = null));
    return asking.catch((e) => {
      failedAt = now();
      if (kept) return kept.jobs;
      throw e;
    });
  };
}

export async function jobRoutes(app: FastifyInstance, deps: Deps) {
  const { config, store, fetch: f, auth } = deps;
  const key = config.sight.joobleKey;
  const remote = remotive(f);
  const load = async (id: string): Promise<JobsDoc> => ({ ...emptyJobs(), ...((await store.getDoc<JobsDoc>(id, 'jobs')) ?? {}) });
  const save = (id: string, d: JobsDoc) => store.putDoc(id, 'jobs', d);

  app.get('/jobs/status', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    return { search: true, local: !!key, hasProfile: d.profile.roles.length > 0, hasCv: !!d.profile.cv, lastSearch: d.lastSearch };
  });

  app.get('/jobs/profile', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    return (await load(u.id)).profile;
  });

  app.put<{ Body: Partial<JobProfile> }>('/jobs/profile', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    const b = req.body ?? {};
    const p: JobProfile = {
      ...d.profile,
      ...(b.name !== undefined ? { name: clip(b.name, 80) } : {}),
      ...(b.roles !== undefined ? { roles: list(b.roles, 6) } : {}),
      ...(b.skills !== undefined ? { skills: list(b.skills) } : {}),
      ...(b.location !== undefined ? { location: clip(b.location, 60) } : {}),
      ...(b.remoteOk !== undefined ? { remoteOk: !!b.remoteOk } : {}),
      ...(b.minPay !== undefined ? { minPay: b.minPay ? Math.max(0, Math.round(Number(b.minPay))) || null : null } : {}),
      ...(b.languages !== undefined ? { languages: list(b.languages, 8) } : {}),
      ...(b.about !== undefined ? { about: clip(b.about, 800) } : {}),
      ...(b.experienceYears !== undefined ? { experienceYears: b.experienceYears == null ? null : Math.max(0, Math.min(60, Math.round(Number(b.experienceYears)))) } : {}),
      ...(b.education !== undefined ? { education: clip(b.education, 200) } : {}),
      ...(b.cv !== undefined ? { cv: String(b.cv ?? '').slice(0, 12_000) } : {}),
      ...(b.email !== undefined ? { email: b.email ? clip(b.email, 120) : null } : {}),
      ...(b.phone !== undefined ? { phone: b.phone ? clip(b.phone, 30) : null } : {}),
    };
    await save(u.id, { ...d, profile: p });
    return p;
  });

  /** Finds new jobs that fit. Scam jobs are kept aside with the reasons, never offered as good. */
  app.post<{ Body: { q?: string; location?: string } }>('/jobs/search', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    const q = clip(req.body?.q, 80) || d.profile.roles.join(', ');
    if (!q) return reply.code(400).send({ error: 'needs_profile' });
    const loc = clip(req.body?.location, 60) || d.profile.location || 'Nigeria';
    let found: Job[] = [];
    try {
      const searches: Promise<Job[]>[] = [];
      if (key) searches.push(jooble(key, f, q, loc));
      if (key && d.profile.remoteOk) searches.push(jooble(key, f, `${q} remote`, 'Nigeria'));
      // Without the Nigerian job site, work from home is all Kin can offer, so it always looks there.
      if (d.profile.remoteOk || !key) searches.push(remote().then((all) => all.filter((x) => scoreJob(x, { ...d.profile, roles: req.body?.q ? [q] : d.profile.roles }).score >= 35)));
      const got = await Promise.allSettled(searches);
      const worked = got.filter((x) => x.status === 'fulfilled');
      if (!worked.length) throw (got[0] as PromiseRejectedResult).reason;
      found = worked.flatMap((x) => x.value);
    } catch (e) {
      req.log.warn({ err: (e as Error).message }, 'job search failed');
      return reply.code(502).send({ error: 'search_failed' });
    }
    const now = new Date().toISOString();
    const known = new Set([...d.seen, ...d.matches.map((m) => m.id)]);
    const fresh: Match[] = [];
    for (const j of found) {
      if (known.has(j.id) || !j.title || !j.link) continue;
      known.add(j.id);
      const { score, why } = scoreJob(j, d.profile);
      const { reasons } = scamCheck(j);
      fresh.push({ ...j, score, why, scam: reasons, foundAt: now });
    }
    fresh.sort((a, b) => Number(a.scam.length > 0) - Number(b.scam.length > 0) || b.score - a.score);
    const matches = [...fresh, ...d.matches].slice(0, 120);
    await save(u.id, { ...d, matches, lastSearch: now });
    const good = fresh.filter((m) => !m.scam.length && m.score >= 35);
    return {
      fresh: fresh.slice(0, 30),
      best: good[0] ?? null,
      speech: good[0] ? `I found ${good.length} new job${good.length === 1 ? '' : 's'} for you. The best one: ${jobSpeech(good[0], good[0].score)}` : 'No new jobs that fit you today. I will look again tomorrow.',
    };
  });

  app.get('/jobs/matches', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    const taken = new Set(d.apps.map((a) => a.id));
    return { matches: d.matches.filter((m) => !d.seen.includes(m.id) && !taken.has(m.id)).slice(0, 40) };
  });

  app.post<{ Params: { id: string } }>('/jobs/matches/:id/skip', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    await save(u.id, { ...d, seen: [...new Set([...d.seen, req.params.id])].slice(-1000) });
    return { ok: true };
  });

  app.get('/jobs/apps', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    return { apps: (await load(u.id)).apps };
  });

  /** Starts an application for a found job. */
  app.post<{ Body: { jobId?: string } }>('/jobs/apps', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    const id = String(req.body?.jobId ?? '');
    const have = d.apps.find((a) => a.id === id);
    if (have) return { app: have, route: applyRoute(have.job) };
    const m = d.matches.find((x) => x.id === id);
    if (!m) return reply.code(404).send({ error: 'not_found' });
    if (m.scam.length) return reply.code(409).send({ error: 'scam_job', reasons: m.scam });
    const { score: _s, why: _w, scam: _c, foundAt: _f, ...job } = m;
    const a = newApplication(job);
    await save(u.id, { ...d, apps: [a, ...d.apps].slice(0, 200) });
    return { app: a, route: applyRoute(job) };
  });

  /** One step on an application; the rules (a yes before sending) live in step(). */
  app.post<{ Params: { id: string }; Body: AppEvent }>('/jobs/apps/:id/step', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await load(u.id);
    const a = d.apps.find((x) => x.id === req.params.id);
    if (!a) return reply.code(404).send({ error: 'not_found' });
    const e = req.body;
    if (!e || typeof e !== 'object' || !('type' in e)) return reply.code(400).send({ error: 'bad_step' });
    const r = step(a, e);
    if (!r.ok) return reply.code(409).send({ error: r.reason });
    await save(u.id, { ...d, apps: d.apps.map((x) => (x.id === a.id ? r.app : x)) });
    return { app: r.app };
  });
}
