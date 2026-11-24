import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config.ts';
import type { Caregiver, SightProfile, Store, User } from '../store.ts';
import { checkPassword, hashPassword, seal, signToken, unseal, verifyToken } from '../crypto.ts';
import { callOut, normalPhone, sendSms } from './at.ts';
import { checkScam } from './scam.ts';
import { weatherSource } from './weather.ts';
import { ussd, voice, type CallState, type LineDeps } from './phoneline.ts';
import { cardPage, chargeSaved, checkLimits, feesFor, listBanks, newRef, resolveAccount, transfer, verifyCharge, type Paystack } from './money.ts';

// Kin Sight's server side: caregivers and SOS, the phone line (USSD and voice), weather and
// scam checks, walking directions, the face check and sending money. Every outside service is
// optional; a route whose keys are missing answers 503 with what is missing, and the app falls
// back to what the phone can do alone (texting from the phone, its own map, its own voice).

type Deps = {
  config: Config;
  store: Store;
  fetch: typeof fetch;
  auth: (req: FastifyRequest, reply: FastifyReply) => Promise<User | null>;
};

const LAGOS = { lat: 6.5244, lon: 3.3792 };
const SEND_TTL = 10 * 60; // a read-back is good for 10 minutes
const FACE_TTL = 10 * 60_000;

export async function sightRoutes(app: FastifyInstance, { config, store, fetch: f, auth }: Deps) {
  const s = config.sight;
  const weather = weatherSource(f);
  const paystack: Paystack | null = config.credits.paystackSecret ? { secret: config.credits.paystackSecret, f } : null;
  const faces = new Map<string, { userId: string; pass: boolean; at: number }>();
  const calls: CallState = new Map();

  const profileOf = async (id: string): Promise<SightProfile> =>
    (await store.getSight(id)) ?? { phone: null, pinHash: null, caregivers: [], lastLat: null, lastLon: null, lastAt: null, cardSealed: null, payees: [] };
  const where = (p: SightProfile) => (p.lastLat != null && p.lastLon != null ? { lat: p.lastLat, lon: p.lastLon } : null);
  const mapLink = (lat: number, lon: number) => `https://maps.google.com/?q=${lat.toFixed(5)},${lon.toFixed(5)}`;

  async function alertCaregivers(user: { id: string; name: string }, p: SightProfile, text: (name: string) => string): Promise<{ to: string; ok: boolean }[]> {
    if (!s.at || !p.caregivers.length) return [];
    const res = await sendSms(s.at, p.caregivers.map((c) => c.phone), text(user.name || 'Your Kin Sight friend'), f).catch(() => []);
    return res.map((r) => ({ to: r.to, ok: r.ok }));
  }

  // ---- Status and profile

  app.get('/sight/status', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    return {
      sms: !!s.at,
      ussd: !!s.at && !!s.at.ussdCode,
      ussdCode: s.at?.ussdCode ?? null,
      voiceLine: !!s.at?.voiceNumber,
      voiceNumber: s.at?.voiceNumber ?? null,
      maps: !!s.mapsKey,
      face: !!s.smile,
      voiceprint: !!s.picovoiceKey,
      money: !!paystack,
      volunteer: s.volunteer,
      priceFactor: s.priceFactor,
      limits: { daily: s.dailyLimitNgn, newPayee: s.newPayeeLimitNgn },
    };
  });

  app.get('/sight/profile', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const p = await profileOf(u.id);
    return { phone: p.phone, hasPin: !!p.pinHash, caregivers: p.caregivers, savedCard: !!p.cardSealed };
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

  app.get<{ Querystring: { lat?: string; lon?: string } }>('/sight/weather', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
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

  app.get<{ Querystring: { lat?: string; lon?: string } }>('/sight/place', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!s.mapsKey) return reply.code(503).send({ error: 'maps_not_ready' });
    const q = new URLSearchParams({ latlng: `${Number(req.query.lat)},${Number(req.query.lon)}`, key: s.mapsKey, result_type: 'street_address|route|premise' });
    const r = await f(`https://maps.googleapis.com/maps/api/geocode/json?${q}`);
    const j = (await r.json().catch(() => null)) as { results?: { formatted_address?: string }[] } | null;
    return { address: j?.results?.[0]?.formatted_address ?? null };
  });

  app.get<{ Querystring: { lat?: string; lon?: string; to?: string } }>('/sight/walk', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!s.mapsKey) return reply.code(503).send({ error: 'maps_not_ready' });
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const to = String(req.query.to ?? '').trim().slice(0, 200);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !to) return reply.code(400).send({ error: 'bad_request' });
    const pq = new URLSearchParams({ query: to, location: `${lat},${lon}`, radius: '5000', key: s.mapsKey });
    const pr = await f(`https://maps.googleapis.com/maps/api/place/textsearch/json?${pq}`);
    const pj = (await pr.json().catch(() => null)) as { results?: { name: string; formatted_address?: string; geometry: { location: { lat: number; lng: number } } }[] } | null;
    const place = pj?.results?.[0];
    if (!place) return reply.code(404).send({ error: 'place_not_found' });
    const dq = new URLSearchParams({ origin: `${lat},${lon}`, destination: `${place.geometry.location.lat},${place.geometry.location.lng}`, mode: 'walking', key: s.mapsKey });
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

  app.get('/sight/voiceprint/key', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!s.picovoiceKey) return reply.code(503).send({ error: 'voiceprint_not_ready' });
    return { accessKey: s.picovoiceKey };
  });

  // ---- Face check (Smile ID SmartSelfie). The app's Smile ID screen uses this signature;
  // Smile ID then posts the result to our callback.

  const smileSig = (timestamp: string) => createHmac('sha256', s.smile!.apiKey).update(timestamp + s.smile!.partnerId + 'sid_request').digest('base64');

  app.post('/sight/face/start', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!s.smile) return reply.code(503).send({ error: 'face_not_ready' });
    const timestamp = new Date().toISOString();
    const jobId = `kin-${randomUUID()}`;
    faces.set(jobId, { userId: u.id, pass: false, at: Date.now() });
    return {
      partnerId: s.smile.partnerId,
      environment: s.smile.env,
      timestamp,
      signature: smileSig(timestamp),
      userId: `kin-${u.id}`,
      jobId,
      callbackUrl: `${config.publicUrl}/sight/face/callback`,
    };
  });

  app.post<{ Body: { signature?: string; timestamp?: string; ResultCode?: string; PartnerParams?: { job_id?: string; user_id?: string } } }>('/sight/face/callback', async (req, reply) => {
    if (!s.smile) return reply.code(503).send();
    const b = req.body ?? {};
    const want = Buffer.from(smileSig(String(b.timestamp ?? '')));
    const got = Buffer.from(String(b.signature ?? ''));
    if (want.length !== got.length || !timingSafeEqual(want, got)) return reply.code(401).send();
    const job = faces.get(String(b.PartnerParams?.job_id ?? ''));
    // 0810/0820: face matched (enrol / authenticate); 1012/1020: liveness and match passed on the newer products.
    if (job) faces.set(String(b.PartnerParams?.job_id), { ...job, pass: ['0810', '0820', '1012', '1020'].includes(String(b.ResultCode)), at: Date.now() });
    return { ok: true };
  });

  app.get<{ Querystring: { job?: string } }>('/sight/face/result', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const j = faces.get(String(req.query.job ?? ''));
    if (!j || j.userId !== u.id) return reply.code(404).send({ error: 'unknown_job' });
    return { pass: j.pass };
  });

  // ---- Money

  const needPaystack = (reply: FastifyReply) => {
    if (paystack) return false;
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
    if (!u || needPaystack(reply)) return;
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

  /** Moves a send forward as far as it can go right now. Safe to call again and again. */
  async function advance(ref: string, email: string): Promise<{ status: string; payUrl?: string; detail?: string | null }> {
    const send = await store.getSend(ref);
    if (!send) return { status: 'unknown' };
    if (send.status === 'sent' || send.status === 'failed') return { status: send.status, detail: send.detail };
    const fees = feesFor(send.amountNgn);
    if (send.status === 'waiting' || send.status === 'charging') {
      const v = await verifyCharge(paystack!, ref);
      if (!v.paid) return { status: send.status, detail: v.pending ? 'waiting_for_payment' : send.detail };
      if (v.amountKobo !== fees.total * 100) {
        await store.updateSend(ref, { status: 'failed', detail: 'amount_mismatch' });
        return { status: 'failed', detail: 'amount_mismatch' };
      }
      if (v.authorization && v.reusable) await store.putSight(send.userId, { cardSealed: seal(JSON.stringify({ code: v.authorization, email }), config.encryptionKey) });
      await store.updateSend(ref, { status: 'sending' });
    }
    const t = await transfer(paystack!, send);
    if (t.ok) {
      const p = await profileOf(send.userId);
      await store.updateSend(ref, { status: 'sent', detail: t.status });
      if (!p.payees.includes(send.payee)) await store.putSight(send.userId, { payees: [...p.payees, send.payee].slice(-200) });
      return { status: 'sent', detail: t.status };
    }
    // The person has paid but the transfer didn't go: keep it "sending" so it's retried, and say why.
    await store.updateSend(ref, { detail: t.status === 'otp' ? 'transfer_otp_on' : t.message.slice(0, 120) });
    return { status: 'sending', detail: t.status === 'otp' ? 'transfer_otp_on' : 'transfer_retrying' };
  }

  app.post<{ Body: { token?: string; proof?: { method?: string; faceJob?: string } } }>('/sight/money/send', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u || needPaystack(reply)) return;
    const c = verifyToken<SendClaim>(String(req.body?.token ?? ''), config.jwtSecret);
    if (!c || c.kind !== 'sight-send' || c.sub !== u.id) return reply.code(400).send({ error: 'expired' });
    const method = String(req.body?.proof?.method ?? '');
    if (!['fingerprint', 'passkey', 'rhythm', 'face', 'voice'].includes(method)) return reply.code(400).send({ error: 'needs_proof' });
    // With Smile ID on, money always needs a face check that passed in the last 10 minutes.
    if (s.smile) {
      const j = faces.get(String(req.body?.proof?.faceJob ?? ''));
      if (!j || j.userId !== u.id || !j.pass || Date.now() - j.at > FACE_TTL) return reply.code(403).send({ error: 'face_check_needed' });
    }
    const existing = await store.getSend(c.ref);
    if (existing) return { ...(await advance(c.ref, u.email)), ref: c.ref };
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

  /** For the Paystack webhook: a Kin Sight charge just succeeded. */
  return {
    async onCharge(ref: string) {
      const send = await store.getSend(ref);
      const user = send && (await store.userById(send.userId));
      if (send && user && paystack) await advance(ref, user.email);
    },
  };
}
