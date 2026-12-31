import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config.ts';
import { emptySight, type Caregiver, type SightProfile, type Store, type User } from '../store.ts';
import { checkPassword, hashPassword, seal, signToken, unseal, verifyToken } from '../crypto.ts';
import { callOut, normalPhone, sendSms } from './at.ts';
import { checkScam } from './scam.ts';
import { weatherSource } from './weather.ts';
import { MapError, osmMaps } from './osm.ts';
import { isNaija, spitch } from './spitch.ts';
import { ussd, voice, type CallState, type LineDeps } from './phoneline.ts';
import { eagleEngine, MAX_SAMPLES, MIN_SAMPLES, pcmFrom, VOICE_PASS, type VoiceEngine } from './voiceid.ts';
import { cardPage, chargeSaved, checkLimits, feesFor, listBanks, newRef, refund, resolveAccount, transfer, transferState, verifyCharge, type Paystack } from './money.ts';

// Kin Sight's server side: caregivers and SOS, the phone line (USSD and voice), weather and
// scam checks, walking directions, the face check and sending money. Every outside service is
// optional; a route whose keys are missing answers 503 with what is missing, and the app falls
// back to what the phone can do alone (texting from the phone, its own map, its own voice).

type Deps = {
  config: Config;
  store: Store;
  fetch: typeof fetch;
  auth: (req: FastifyRequest, reply: FastifyReply) => Promise<User | null>;
  /** Who is asking, if they are signed in. Never answers for them. */
  userOf: (req: FastifyRequest) => Promise<User | null>;
  /** For tests: a stand-in for Picovoice Eagle. */
  voiceEngine?: VoiceEngine;
  /** Money care's safety lock: whether this send has the trusted person's yes, when it needs one. */
  secondYes?: (userId: string, token: string, amount: number) => Promise<'not_needed' | 'yes' | 'waiting' | 'no' | 'missing'>;
};

const LAGOS = { lat: 6.5244, lon: 3.3792 };
const SEND_TTL = 10 * 60; // a read-back is good for 10 minutes
const FACE_TTL = 10 * 60_000;
const SEND_TRIES_MS = 2 * 3600_000; // paid but not sent after this long: the money goes back

export async function sightRoutes(app: FastifyInstance, deps: Deps) {
  const { config, store, fetch: f, auth, userOf } = deps;
  const s = config.sight;
  const weather = weatherSource(f);
  const osm = osmMaps(f, process.env.NODE_ENV === 'test' ? 0 : undefined);
  const naija = s.spitchKey ? spitch(s.spitchKey, f) : null;
  // Safety features work before anyone signs in; the paid map is only for people we know.
  const open = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };
  const known = async (req: FastifyRequest) => !!s.mapsKey && !!req.headers.authorization && !!(await userOf(req));
  const pointOf = (lat: unknown, lon: unknown) => {
    const p = { lat: Number(lat), lon: Number(lon) };
    return lat !== undefined && lon !== undefined && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? p : null;
  };
  const mapFail = (e: unknown, reply: FastifyReply) => (e instanceof MapError ? reply.code(e.status).send({ error: e.message }) : reply.code(502).send({ error: 'maps_unavailable' }));
  const paystack: Paystack | null = config.credits.paystackSecret ? { secret: config.credits.paystackSecret, f } : null;
  const faces = new Map<string, { userId: string; pass: boolean; at: number; enrol?: boolean; expect?: string | null }>();
  const calls: CallState = new Map();

  const profileOf = async (id: string): Promise<SightProfile> =>
    (await store.getSight(id)) ?? emptySight();
  const where = (p: SightProfile) => (p.lastLat != null && p.lastLon != null ? { lat: p.lastLat, lon: p.lastLon } : null);
  const mapLink = (lat: number, lon: number) => `https://maps.google.com/?q=${lat.toFixed(5)},${lon.toFixed(5)}`;

  async function alertCaregivers(user: { id: string; name: string }, p: SightProfile, text: (name: string) => string): Promise<{ to: string; ok: boolean }[]> {
    if (!s.at || !p.caregivers.length) return [];
    const res = await sendSms(s.at, p.caregivers.map((c) => c.phone), text(user.name || 'Your Kin Sight friend'), f).catch(() => []);
    return res.map((r) => ({ to: r.to, ok: r.ok }));
  }

  // ---- Status and profile

  app.get('/sight/status', async () => {
    return {
      sms: !!s.at,
      ussd: !!s.at && !!s.at.ussdCode,
      ussdCode: s.at?.ussdCode ?? null,
      voiceLine: !!s.at?.voiceNumber,
      voiceNumber: s.at?.voiceNumber ?? null,
      maps: true, // OpenStreetMap when there is no Google key
      naijaVoice: !!naija,
      face: !!s.smile,
      voiceprint: !!s.picovoiceKey,
      money: !!paystack && s.sendMoney,
      volunteer: s.volunteer,
      priceFactor: s.priceFactor,
      limits: { daily: s.dailyLimitNgn, newPayee: s.newPayeeLimitNgn },
    };
  });

  app.get('/sight/profile', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const p = await profileOf(u.id);
    return { phone: p.phone, hasPin: !!p.pinHash, caregivers: p.caregivers, savedCard: !!p.cardSealed, hasFace: !!p.faceUserId, hasVoice: !!p.voiceSealed };
  });

  app.put<{ Body: { caregivers?: Caregiver[] } }>('/sight/caregivers', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const list = Array.isArray(req.body?.caregivers) ? req.body.caregivers : null;
    if (!list || list.length > 5) return reply.code(400).send({ error: 'bad_caregivers' });
    const clean: Caregiver[] = [];
    for (const c of list) {
      const phone = normalPhone(c?.phone);
      if (!phone) return reply.code(400).send({ error: 'bad_phone', name: String(c?.name ?? '') });
      clean.push({ name: String(c?.name ?? '').trim().slice(0, 40) || phone, phone });
    }
    await store.putSight(u.id, { caregivers: clean });
    return { caregivers: clean };
  });

  app.put<{ Body: { phone?: string; pin?: string } }>('/sight/phone', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const phone = normalPhone(req.body?.phone);
    const pin = String(req.body?.pin ?? '');
    if (!phone) return reply.code(400).send({ error: 'bad_phone' });
    if (!/^\d{4,6}$/.test(pin) || /^(\d)\1+$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return reply.code(400).send({ error: 'weak_pin' });
    try {
      await store.putSight(u.id, { phone, pinHash: await hashPassword(pin) });
    } catch (e) {
      if ((e as Error).message === 'phone_taken') return reply.code(409).send({ error: 'phone_taken' });
      throw e;
    }
    return { phone };
  });

  app.delete('/sight/phone', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    await store.putSight(u.id, { phone: null, pinHash: null });
    return reply.code(204).send();
  });

  app.put<{ Body: { lat?: number; lon?: number } }>('/sight/where', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const lat = Number(req.body?.lat);
    const lon = Number(req.body?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return reply.code(400).send({ error: 'bad_point' });
    await store.putSight(u.id, { lastLat: lat, lastLon: lon, lastAt: new Date() });
    return { ok: true };
  });

  // ---- SOS. Free, always. The app texts from the phone itself when this can't.

  app.post<{ Body: { lat?: number; lon?: number; kind?: 'sos' | 'fall' } }>('/sight/sos', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    let p = await profileOf(u.id);
    const lat = Number(req.body?.lat);
    const lon = Number(req.body?.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) p = await store.putSight(u.id, { lastLat: lat, lastLon: lon, lastAt: new Date() });
    if (!p.caregivers.length) return reply.code(409).send({ error: 'no_caregivers' });
    if (!s.at) return reply.code(503).send({ error: 'sms_not_ready', caregivers: p.caregivers });
    const pt = where(p);
    const fall = req.body?.kind === 'fall';
    const sent = await alertCaregivers(u, p, (name) =>
      `${fall ? 'FALL' : 'SOS'} from ${name} (Kin Sight): ${fall ? 'it looks like they fell and did not answer' : 'they need help now'}.${pt ? ` Location: ${mapLink(pt.lat, pt.lon)}` : ''} Please call them.`,
    );
    return { sent, caregivers: p.caregivers };
  });

  app.post('/sight/safe', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const p = await profileOf(u.id);
    if (!s.at) return reply.code(503).send({ error: 'sms_not_ready', caregivers: p.caregivers });
    const sent = await alertCaregivers(u, p, (name) => `${name} is safe now (Kin Sight). Thank you for checking.`);
    return { sent };
  });

  // ---- Weather, scams, places

  app.get<{ Querystring: { lat?: string; lon?: string } }>('/sight/weather', open, async (req, reply) => {
    const lat = Number(req.query.lat ?? LAGOS.lat);
    const lon = Number(req.query.lon ?? LAGOS.lon);
    try {
      const w = await weather(lat, lon);
      if (!w) return reply.code(503).send({ error: 'weather_unavailable' });
      return w;
    } catch {
      return reply.code(400).send({ error: 'bad_point' });
    }
  });

  app.post<{ Body: { text?: string } }>('/sight/scam', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    return checkScam(String(req.body?.text ?? ''));
  });

  const strip = (h: string) => h.replace(/<div[^>]*>/g, '. ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

  app.get<{ Querystring: { lat?: string; lon?: string } }>('/sight/place', open, async (req, reply) => {
    const pt = pointOf(req.query.lat, req.query.lon);
    if (!pt) return reply.code(400).send({ error: 'bad_point' });
    if (!(await known(req))) return osm.address(pt).then((address) => ({ address }), (e) => mapFail(e, reply));
    const q = new URLSearchParams({ latlng: `${pt.lat},${pt.lon}`, key: s.mapsKey!, result_type: 'street_address|route|premise' });
    const r = await f(`https://maps.googleapis.com/maps/api/geocode/json?${q}`);
    const j = (await r.json().catch(() => null)) as { results?: { formatted_address?: string }[] } | null;
    const address = j?.results?.[0]?.formatted_address;
    // A key Google refuses, or a street it doesn't know: ask OpenStreetMap.
    return address ? { address } : osm.address(pt).then((a) => ({ address: a }), (e) => mapFail(e, reply));
  });

  app.get<{ Querystring: { lat?: string; lon?: string; to?: string; tlat?: string; tlon?: string } }>('/sight/walk', open, async (req, reply) => {
    const from = pointOf(req.query.lat, req.query.lon);
    /** A place the person saved themselves needs no searching for. */
    const saved = pointOf(req.query.tlat, req.query.tlon);
    const to = String(req.query.to ?? '').trim().slice(0, 200);
    if (!from || !to) return reply.code(400).send({ error: 'bad_request' });
    const { lat, lon } = from;
    if (saved || !(await known(req))) return osm.walk(from, to, saved).catch((e) => mapFail(e, reply));
    const pq = new URLSearchParams({ query: to, location: `${lat},${lon}`, radius: '5000', key: s.mapsKey! });
    const pr = await f(`https://maps.googleapis.com/maps/api/place/textsearch/json?${pq}`);
    const pj = (await pr.json().catch(() => null)) as { results?: { name: string; formatted_address?: string; geometry: { location: { lat: number; lng: number } } }[] } | null;
    const place = pj?.results?.[0];
    if (!place) return osm.walk(from, to, null).catch((e) => mapFail(e, reply));
    const dq = new URLSearchParams({ origin: `${lat},${lon}`, destination: `${place.geometry.location.lat},${place.geometry.location.lng}`, mode: 'walking', key: s.mapsKey! });
    const dr = await f(`https://maps.googleapis.com/maps/api/directions/json?${dq}`);
    type Step = { html_instructions: string; distance: { value: number }; maneuver?: string; end_location: { lat: number; lng: number } };
    const dj = (await dr.json().catch(() => null)) as { routes?: { legs: { distance: { value: number }; duration: { value: number }; steps: Step[] }[] }[] } | null;
    const leg = dj?.routes?.[0]?.legs?.[0];
    if (!leg) return reply.code(404).send({ error: 'no_route' });
    return {
      place: { name: place.name, address: place.formatted_address ?? null, lat: place.geometry.location.lat, lon: place.geometry.location.lng },
      distanceM: leg.distance.value,
      minutes: Math.round(leg.duration.value / 60),
      steps: leg.steps.map((st) => ({ text: strip(st.html_instructions), distanceM: st.distance.value, maneuver: st.maneuver ?? null, lat: st.end_location.lat, lon: st.end_location.lng })),
    };
  });

  // ---- Kin's voice in Yorùbá, Igbo and Hausa

  app.post<{ Body: { text?: string; lang?: string } }>('/sight/say', { config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!naija) return reply.code(503).send({ error: 'naija_voice_not_ready' });
    const text = String(req.body?.text ?? '').trim();
    const lang = req.body?.lang;
    if (!text || text.length > 1000 || !isNaija(lang)) return reply.code(400).send({ error: 'bad_request' });
    try {
      return { audio: await naija(text, lang) };
    } catch (e) {
      req.log.warn({ err: (e as Error).message }, 'nigerian voice failed');
      return reply.code(502).send({ error: 'voice_failed' });
    }
  });

  // ---- Voiceprint (Picovoice Eagle on the server; the key never leaves it)

  const voices = new Map<string, { userId: string; pass: boolean; at: number }>();
  let voiceEngine: Promise<VoiceEngine> | null = deps.voiceEngine ? Promise.resolve(deps.voiceEngine) : null;
  const engine = () => (voiceEngine ??= eagleEngine(s.picovoiceKey!));

  app.post<{ Body: { pcm?: string; done?: boolean; restart?: boolean } }>('/sight/voiceprint/enroll', { bodyLimit: 1_000_000, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!s.picovoiceKey) return reply.code(503).send({ error: 'voiceprint_not_ready' });
    const e = await engine();
    if (req.body?.restart) e.cancel(u.id);
    const pcm = req.body?.pcm ? pcmFrom(req.body.pcm) : null;
    if (req.body?.pcm && (!pcm || pcm.length > MAX_SAMPLES)) return reply.code(400).send({ error: 'bad_audio' });
    const percent = pcm ? e.enroll(u.id, pcm) : 0;
    if (percent >= 100 || req.body?.done) {
      const profile = e.finish(u.id);
      if (!profile) return { percent, saved: false };
      await store.putSight(u.id, { voiceSealed: seal(Buffer.from(profile).toString('base64'), config.encryptionKey) });
      return { percent: 100, saved: true };
    }
    return { percent, saved: false };
  });

  app.post<{ Body: { pcm?: string } }>('/sight/voiceprint/check', { bodyLimit: 1_000_000, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!s.picovoiceKey) return reply.code(503).send({ error: 'voiceprint_not_ready' });
    const p = await profileOf(u.id);
    if (!p.voiceSealed) return reply.code(409).send({ error: 'no_voiceprint' });
    const pcm = pcmFrom(String(req.body?.pcm ?? ''));
    if (!pcm || pcm.length < MIN_SAMPLES || pcm.length > MAX_SAMPLES) return reply.code(400).send({ error: 'bad_audio' });
    const profile = new Uint8Array(Buffer.from(unseal(p.voiceSealed, config.encryptionKey), 'base64'));
    const score = (await engine()).score(pcm, profile);
    const pass = score >= VOICE_PASS;
    const job = `v-${randomUUID()}`;
    voices.set(job, { userId: u.id, pass, at: Date.now() });
    return { pass, job };
  });

  app.delete('/sight/voiceprint', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    await store.putSight(u.id, { voiceSealed: null });
    return { ok: true };
  });

  // ---- Face check (Smile ID SmartSelfie, v3). The app's Smile ID screen takes the selfie
  // with a short-lived token from us; Smile ID posts the result to our callback.
  // The first time it enrols your face; after that each check must match it.

  const smileBase = () => (s.smile!.env === 'production' ? 'https://api.smileidentity.com' : 'https://testapi.smileidentity.com');
  const smileSig = (timestamp: string) => createHmac('sha256', s.smile!.apiKey).update(timestamp + s.smile!.partnerId + 'sid_request').digest('base64');
  const sameSig = (want: string, got: string) => {
    const a = Buffer.from(want);
    const b = Buffer.from(got);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  /** Results can arrive before the app tells us the job, so they wait here by job id. */
  const faceResults = new Map<string, { pass: boolean; userId: string | null; at: number }>();

  /**
   * Joins a Smile ID result to the person's job. A check only passes for the face they
   * enrolled; an enrolment that passed saves Smile ID's user id (from Smile ID, not the phone).
   */
  async function settleFace(jobId: string, r: { pass: boolean; userId: string | null; at: number }) {
    const job = faces.get(jobId);
    if (!job) return false;
    let pass = r.pass;
    if (!job.enrol && job.expect && r.userId && r.userId !== job.expect) pass = false;
    if (pass && job.enrol && r.userId) {
      const p = await profileOf(job.userId);
      if (!p.faceUserId) await store.putSight(job.userId, { faceUserId: r.userId });
    }
    faces.set(jobId, { ...job, pass, at: r.at });
    return pass;
  }

  async function smileToken() {
    const form = new FormData();
    form.set('partner_id', s.smile!.partnerId);
    const r = await f(`${smileBase()}/v3/token`, { method: 'POST', headers: { 'smileid-partner-id': s.smile!.partnerId, 'smileid-api-key': s.smile!.apiKey }, body: form });
    if (!r.ok) throw new Error(`smile_token_${r.status}`);
    return String(((await r.json()) as { token?: string }).token ?? '');
  }

  app.post('/sight/face/start', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!s.smile) return reply.code(503).send({ error: 'face_not_ready' });
    const p = await profileOf(u.id);
    try {
      return {
        partnerId: s.smile.partnerId,
        environment: s.smile.env,
        token: await smileToken(),
        mode: p.faceUserId ? 'check' : 'enrol',
        userId: p.faceUserId,
        callbackUrl: `${config.publicUrl}/sight/face/callback`,
      };
    } catch {
      return reply.code(502).send({ error: 'face_unavailable' });
    }
  });

  /** The app says which job it just sent, so the result is tied to this person. */
  app.post<{ Body: { jobId?: string; userId?: string; mode?: string } }>('/sight/face/sent', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!s.smile) return reply.code(503).send({ error: 'face_not_ready' });
    const jobId = String(req.body?.jobId ?? '').slice(0, 100);
    const smileUser = String(req.body?.userId ?? '').slice(0, 100);
    if (!jobId) return reply.code(400).send({ error: 'bad_job' });
    const p = await profileOf(u.id);
    const enrol = !p.faceUserId;
    // A check must be for the face this person enrolled, never someone else's.
    if (!enrol && smileUser && smileUser !== p.faceUserId) return reply.code(403).send({ error: 'wrong_face' });
    if (faces.has(jobId) && faces.get(jobId)!.userId !== u.id) return reply.code(409).send({ error: 'job_taken' });
    const early = faceResults.get(jobId);
    const job = { userId: u.id, pass: false, at: early?.at ?? Date.now(), enrol, expect: p.faceUserId };
    faces.set(jobId, job);
    const pass = early ? await settleFace(jobId, early) : false;
    return { ok: true, pass, waiting: !early };
  });

  app.post<{ Body: Record<string, any> }>('/sight/face/callback', async (req, reply) => {
    if (!s.smile) return reply.code(503).send();
    const b = req.body ?? {};
    const h = req.headers;
    // v3 sends the signature in headers; older jobs put it in the body.
    const ts = String(h['response-timestamp'] ?? b.timestamp ?? '');
    const sig = String(h['response-signature'] ?? b.signature ?? '');
    if (!ts || !sig || !sameSig(smileSig(ts), sig)) return reply.code(401).send();
    const jobId = String(h['smileid-job-id'] ?? b.job_id ?? b.PartnerParams?.job_id ?? b.partner_params?.job_id ?? '');
    if (!jobId) return { ok: true };
    const status = String(b.status ?? '').toLowerCase();
    // v3: "clear" means the face matched and was live. Older codes: 0810/0820 matched, 1012/1020 passed.
    const pass = status ? status === 'clear' : ['0810', '0820', '1012', '1020'].includes(String(b.ResultCode));
    const smileUser = String(h['user-id'] ?? b.user_id ?? b.partner_params?.user_id ?? b.PartnerParams?.user_id ?? '') || null;
    const result = { pass, userId: smileUser, at: Date.now() };
    faceResults.set(jobId, result);
    await settleFace(jobId, result);
    return { ok: true };
  });

  app.get<{ Querystring: { job?: string } }>('/sight/face/result', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const j = faces.get(String(req.query.job ?? ''));
    if (!j || j.userId !== u.id) return reply.code(404).send({ error: 'unknown_job' });
    const done = faceResults.has(String(req.query.job));
    return { pass: j.pass, done };
  });

  // Forget old results now and then.
  const faceSweep = setInterval(() => {
    const old = Date.now() - 30 * 60_000;
    for (const [k, v] of faceResults) if (v.at < old) faceResults.delete(k);
    for (const [k, v] of faces) if (v.at < old) faces.delete(k);
  }, 5 * 60_000);
  faceSweep.unref?.();
  app.addHook('onClose', async () => clearInterval(faceSweep));

  // ---- Money

  const needPaystack = (reply: FastifyReply) => {
    if (paystack) return false;
    reply.code(503).send({ error: 'money_not_ready' });
    return true;
  };

  // Only new sends are stopped: one already paid for can still finish.
  const sendsOff = (reply: FastifyReply) => {
    if (paystack && s.sendMoney) return false;
    reply.code(503).send({ error: 'money_not_ready' });
    return true;
  };

  app.get('/sight/banks', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u || needPaystack(reply)) return;
    try {
      return { banks: await listBanks(paystack!) };
    } catch {
      return reply.code(502).send({ error: 'banks_unavailable' });
    }
  });

  type SendClaim = { kind: 'sight-send'; sub: string; ref: string; bankCode: string; bankName: string; account: string; name: string; amount: number };

  app.post<{ Body: { bankCode?: string; bankName?: string; account?: string; amount?: number } }>('/sight/money/review', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u || sendsOff(reply)) return;
    const bankCode = String(req.body?.bankCode ?? '');
    const account = String(req.body?.account ?? '').replace(/\D/g, '');
    const amount = Math.round(Number(req.body?.amount));
    if (!Number.isFinite(amount) || amount < 100 || amount > 5_000_000) return reply.code(400).send({ error: 'bad_amount' });
    const name = await resolveAccount(paystack!, bankCode, account);
    if (!name) return reply.code(404).send({ error: 'account_not_found' });
    const p = await profileOf(u.id);
    const payee = `${bankCode}:${account}`;
    const lim = await checkLimits(store, u.id, payee, amount, { daily: s.dailyLimitNgn, newPayee: s.newPayeeLimitNgn }, p.payees);
    if (!lim.ok) return reply.code(409).send({ error: lim.reason, most: lim.most, name });
    const fees = feesFor(amount);
    const bankName = String(req.body?.bankName ?? '').slice(0, 60);
    const claim: SendClaim = { kind: 'sight-send', sub: u.id, ref: newRef(), bankCode, bankName, account, name, amount };
    const masked = `${account.slice(0, 3)}…${account.slice(-3)}`;
    return {
      token: signToken(claim, config.jwtSecret, SEND_TTL),
      name,
      bankName,
      account: masked,
      amount,
      fees,
      firstTime: !p.payees.includes(payee),
      savedCard: !!p.cardSealed,
      speech: `${amount.toLocaleString('en-NG')} naira to ${name}${bankName ? ` at ${bankName}` : ''}, account ending ${account.slice(-3)}. Fees are ${fees.total - amount} naira. Shall I send it?`,
    };
  });

  type Moved = { status: string; payUrl?: string; detail?: string | null };

  // The app asking, Paystack telling us and the timer can all arrive together. One at a time per send,
  // so a refund and a transfer can never both go out.
  const turns = new Map<string, Promise<unknown>>();
  function inTurn<T>(ref: string, work: () => Promise<T>): Promise<T> {
    const next = (turns.get(ref) ?? Promise.resolve()).catch(() => {}).then(work);
    turns.set(ref, next);
    const tidy = () => void (turns.get(ref) === next && turns.delete(ref));
    next.then(tidy, tidy);
    return next;
  }

  /** Puts the money back on the card. Kept as "refunding" until Paystack says it is done. */
  async function giveBack(ref: string, why: string): Promise<Moved> {
    // Written down first: from here on this send can only be refunded, whatever happens next.
    await store.updateSend(ref, { status: 'refunding', detail: why });
    const r = await refund(paystack!, ref).catch(() => ({ ok: false, done: false, message: 'network' }));
    if (r.done) {
      await store.updateSend(ref, { status: 'refunded', detail: why });
      return { status: 'refunded', detail: why };
    }
    if (r.ok) await store.updateSend(ref, { detail: 'refund_asked' });
    else app.log.warn({ ref, message: r.message }, 'refund not accepted yet, will try again');
    return { status: 'refunding', detail: r.ok ? 'refund_asked' : why };
  }

  async function markSent(ref: string, detail: 'pending' | 'success'): Promise<Moved> {
    const send = await store.getSend(ref);
    await store.updateSend(ref, { status: 'sent', detail });
    if (send) {
      const p = await profileOf(send.userId);
      if (!p.payees.includes(send.payee)) await store.putSight(send.userId, { payees: [...p.payees, send.payee].slice(-200) });
    }
    return { status: 'sent', detail };
  }

  /** Moves a send forward as far as it can go right now. Safe to call again and again. */
  const advance = (ref: string, email: string) => inTurn(ref, () => step(ref, email));

  async function step(ref: string, email: string): Promise<Moved> {
    const send = await store.getSend(ref);
    if (!send) return { status: 'unknown' };
    if (send.status === 'refunding' && send.detail !== 'refund_asked' && send.detail !== 'refund_failed') return giveBack(ref, send.detail ?? 'transfer_failed');
    if (['sent', 'failed', 'refunding', 'refunded'].includes(send.status)) return { status: send.status, detail: send.detail };
    const fees = feesFor(send.amountNgn);
    if (send.status === 'waiting' || send.status === 'charging') {
      const v = await verifyCharge(paystack!, ref);
      if (!v.paid) return { status: send.status, detail: v.pending ? 'waiting_for_payment' : send.detail };
      if (v.amountKobo !== fees.total * 100) return giveBack(ref, 'amount_mismatch');
      if (v.authorization && v.reusable) await store.putSight(send.userId, { cardSealed: seal(JSON.stringify({ code: v.authorization, email }), config.encryptionKey) });
      await store.updateSend(ref, { status: 'sending' });
    }
    const t = await transfer(paystack!, send).catch(() => ({ ok: false, status: 'unknown', message: 'network' }));
    if (t.ok) return markSent(ref, t.status === 'success' ? 'success' : 'pending');
    // No clear yes. It may still have gone through (a lost reply, or an earlier try), so ask Paystack.
    const state = await transferState(paystack!, ref).catch(() => 'unknown' as const);
    if (state === 'success' || state === 'pending') return markSent(ref, state);
    if (state === 'failed') return giveBack(ref, 'transfer_failed');
    // Paid but not sent, for example Kin's balance is low: try again for a while, then give the money back.
    // An OTP one is left alone, because someone can still approve it in Paystack.
    if (state === 'none' && Date.now() - send.createdAt.getTime() > SEND_TRIES_MS) return giveBack(ref, 'could_not_send');
    const detail = state === 'otp' || t.status === 'otp' ? 'transfer_otp_on' : 'transfer_retrying';
    await store.updateSend(ref, { detail: detail === 'transfer_otp_on' ? detail : t.message.slice(0, 120) });
    return { status: 'sending', detail };
  }

  /** What the bank finally said about a transfer. Asks Paystack itself, so a late or repeated message does no harm. */
  const settleTransfer = (ref: string) =>
    inTurn(ref, async () => {
      const send = await store.getSend(ref);
      if (!send || (send.status !== 'sent' && send.status !== 'sending')) return;
      const state = await transferState(paystack!, ref);
      if (state === 'unknown') throw new Error('transfer_state_unknown');
      if (state === 'success') await markSent(ref, 'success');
      else if (state === 'failed') await giveBack(ref, 'transfer_failed');
    });

  /** Every few minutes: finish what a closed app, a dropped network or a restart left half done. */
  async function sweepSends() {
    if (!paystack) return;
    for (const x of await store.openSends(new Date(Date.now() - 14 * 24 * 3600_000))) {
      // A card page nobody finished within a day will not be paid any more.
      if ((x.status === 'waiting' || x.status === 'charging') && Date.now() - x.createdAt.getTime() > 24 * 3600_000) continue;
      try {
        if (x.status === 'sent') await settleTransfer(x.ref);
        else {
          const user = await store.userById(x.userId);
          if (user) await advance(x.ref, user.email);
        }
      } catch (e) {
        app.log.warn({ ref: x.ref, err: e }, 'send not finished yet');
      }
    }
  }
  const sendSweep = setInterval(() => void sweepSends().catch((e) => app.log.warn({ err: e }, 'send sweep')), 5 * 60_000);
  sendSweep.unref?.();
  app.addHook('onClose', async () => clearInterval(sendSweep));

  app.post<{ Body: { token?: string; proof?: { method?: string; faceJob?: string; voiceJob?: string } } }>('/sight/money/send', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u || sendsOff(reply)) return;
    const c = verifyToken<SendClaim>(String(req.body?.token ?? ''), config.jwtSecret);
    if (!c || c.kind !== 'sight-send' || c.sub !== u.id) return reply.code(400).send({ error: 'expired' });
    const method = String(req.body?.proof?.method ?? '');
    if (!['fingerprint', 'passkey', 'rhythm', 'face', 'voice'].includes(method)) return reply.code(400).send({ error: 'needs_proof' });
    if (method === 'voice') {
      const v = voices.get(String(req.body?.proof?.voiceJob ?? ''));
      if (!v || v.userId !== u.id || !v.pass || Date.now() - v.at > FACE_TTL) return reply.code(403).send({ error: 'voice_check_needed' });
    }
    // With Smile ID on, money always needs a face check that passed in the last 10 minutes.
    if (s.smile) {
      const j = faces.get(String(req.body?.proof?.faceJob ?? ''));
      if (!j || j.userId !== u.id || !j.pass || Date.now() - j.at > FACE_TTL) return reply.code(403).send({ error: 'face_check_needed' });
    }
    const existing = await store.getSend(c.ref);
    if (existing) return { ...(await advance(c.ref, u.email)), ref: c.ref };
    // The safety lock: a big send waits for the trusted person's yes.
    if (deps.secondYes) {
      const yes = await deps.secondYes(u.id, String(req.body?.token ?? ''), c.amount);
      if (yes !== 'not_needed' && yes !== 'yes') return reply.code(403).send({ error: 'second_yes_needed', status: yes });
    }
    const p = await profileOf(u.id);
    const payee = `${c.bankCode}:${c.account}`;
    const lim = await checkLimits(store, u.id, payee, c.amount, { daily: s.dailyLimitNgn, newPayee: s.newPayeeLimitNgn }, p.payees);
    if (!lim.ok) return reply.code(409).send({ error: lim.reason, most: lim.most });
    const send = { ref: c.ref, userId: u.id, amountNgn: c.amount, payee, payeeName: c.name, status: 'waiting' as const, detail: null, createdAt: new Date() };
    if (!(await store.createSend(send))) return { ...(await advance(c.ref, u.email)), ref: c.ref };
    const fees = feesFor(c.amount);
    if (p.cardSealed) {
      let card: { code: string; email: string } | null = null;
      try {
        card = JSON.parse(unseal(p.cardSealed, config.encryptionKey));
      } catch {}
      if (card) {
        await store.updateSend(c.ref, { status: 'charging' });
        const r = await chargeSaved(paystack!, card.email, card.code, send, fees.total);
        if (!r.ok || r.data?.status === 'failed') {
          await store.updateSend(c.ref, { status: 'failed', detail: r.data?.gateway_response ?? r.message });
          return { status: 'failed', detail: 'card_declined', ref: c.ref };
        }
        return { ...(await advance(c.ref, card.email)), ref: c.ref };
      }
    }
    const url = await cardPage(paystack!, u.email, send, fees.total, `${config.publicUrl}/sight/money/done`);
    if (!url) {
      await store.updateSend(c.ref, { status: 'failed', detail: 'paystack_error' });
      return reply.code(502).send({ error: 'paystack_error' });
    }
    return { status: 'waiting', payUrl: url, ref: c.ref };
  });

  app.get<{ Querystring: { ref?: string } }>('/sight/money/status', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u || needPaystack(reply)) return;
    const send = await store.getSend(String(req.query.ref ?? ''));
    if (!send || send.userId !== u.id) return reply.code(404).send({ error: 'unknown_send' });
    return advance(send.ref, u.email);
  });

  app.get<{ Querystring: { reference?: string; trxref?: string } }>('/sight/money/done', async (req, reply) => {
    const ref = String(req.query.reference ?? req.query.trxref ?? '');
    const send = ref.startsWith('sight_') ? await store.getSend(ref) : null;
    if (send && paystack) {
      const user = await store.userById(send.userId);
      if (user) await advance(ref, user.email).catch(() => {});
    }
    return reply.redirect(`${config.appScheme}://sight/money?ref=${encodeURIComponent(ref)}`);
  });

  // ---- Phone line: USSD and voice (Africa's Talking posts forms)

  const lineDeps: LineDeps = {
    async who(phone) {
      const n = normalPhone(phone);
      const hit = n ? await store.sightByPhone(n) : null;
      if (!hit) return null;
      const user = await store.userById(hit.userId);
      return user ? { ...hit, name: user.name } : null;
    },
    checkPin: async (p, pin) => !!p.pinHash && /^\d{4,6}$/.test(pin) && checkPassword(pin, p.pinHash),
    async sos(userId, p, via) {
      const user = await store.userById(userId);
      if (!user) return 0;
      const pt = where(p);
      const sent = await alertCaregivers(user, p, (name) => `SOS from ${name} (Kin Sight, by ${via === 'ussd' ? 'USSD' : 'phone call'}): they need help now.${pt ? ` Last known location: ${mapLink(pt.lat, pt.lon)}` : ''} Please call them.`);
      return sent.filter((x) => x.ok).length;
    },
    async weather(p) {
      const pt = where(p) ?? LAGOS;
      return (await weather(pt.lat, pt.lon).catch(() => null))?.speech ?? null;
    },
    callBack: async (phone) => (s.at ? callOut(s.at, phone, f).catch(() => false) : false),
    volunteerPhone: s.volunteer.phone,
  };

  const keyOk = (req: FastifyRequest) => !s.callbackKey || (req.query as { k?: string }).k === s.callbackKey;

  await app.register(async (forms) => {
    forms.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, body, done) => done(null, Object.fromEntries(new URLSearchParams(String(body)))));
    forms.post<{ Body: Record<string, string> }>('/sight/ussd', { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } }, async (req, reply) => {
      reply.type('text/plain');
      if (!keyOk(req)) return reply.code(401).send('END Not allowed.');
      return ussd(String(req.body?.phoneNumber ?? ''), String(req.body?.text ?? ''), lineDeps);
    });
    forms.post<{ Body: Record<string, string> }>('/sight/voice', { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } }, async (req, reply) => {
      reply.type('application/xml');
      if (!keyOk(req)) return reply.code(401).send('<Response/>');
      const b = req.body ?? {};
      const outbound = b.direction === 'Outbound';
      const phone = outbound ? b.destinationNumber ?? b.clientDialedNumber ?? '' : b.callerNumber ?? '';
      const callback = `${config.publicUrl}/sight/voice${s.callbackKey ? `?k=${encodeURIComponent(s.callbackKey)}` : ''}`;
      return voice({ sessionId: String(b.sessionId ?? randomUUID()), phone, digits: b.dtmfDigits ?? null, active: b.isActive !== '0' }, lineDeps, calls, callback);
    });
  });

  return {
    /** For the Paystack webhook: a Kin Sight charge just succeeded. */
    async onCharge(ref: string) {
      const send = await store.getSend(ref);
      const user = send && (await store.userById(send.userId));
      if (!send || !user || !paystack) return;
      // We had given up on this charge, but the card was debited after all.
      if (send.status === 'failed') {
        if ((await verifyCharge(paystack, ref)).paid) await inTurn(ref, () => giveBack(ref, 'charged_late'));
        return;
      }
      await advance(ref, user.email);
    },
    /** transfer.success, transfer.failed and transfer.reversed. */
    onTransfer: async (ref: string) => {
      if (paystack) await settleTransfer(ref);
    },
    /** refund.processed and refund.failed. */
    onRefund: (ref: string, ok: boolean) =>
      inTurn(ref, async () => {
        const send = await store.getSend(ref);
        if (send?.status !== 'refunding') return;
        if (ok) return store.updateSend(ref, { status: 'refunded' });
        await store.updateSend(ref, { detail: 'refund_failed' });
        app.log.error({ ref }, 'refund failed at Paystack: give this money back by hand');
      }),
    sweepSends,
  };
}
