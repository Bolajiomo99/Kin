import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Device, LinkItem, Store, User } from '../store.ts';
import { checkJob, isOnline, JOB_WAIT_MINUTES, offlineNote, SEND_WAIT_HOURS } from './jobs.ts';

// Kin on your laptop. The laptop app links once with a 6-digit code shown on the phone, then
// asks here for work every few seconds (a long poll, so jobs arrive at once). The phone and the
// laptop pass jobs, clipboard, text, links and files through here. Nothing is kept for long:
// unpicked jobs expire in minutes, files are dropped after a day, everything after a week.

type Deps = {
  store: Store;
  auth: (req: FastifyRequest, reply: FastifyReply) => Promise<User | null>;
};

const MAX_FILE = 15 * 1024 * 1024;
const CODE_MINUTES = 10;
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export async function laptopRoutes(app: FastifyInstance, { store, auth }: Deps) {
  const codes = new Map<string, { userId: string; exp: number }>();
  const waiters = new Map<string, Set<() => void>>();
  const key = (userId: string, to: string) => `${userId}:${to}`;
  const wake = (userId: string, to: string) => {
    for (const w of waiters.get(key(userId, to)) ?? []) w();
  };

  /** Waits until something arrives for `to`, or `seconds` pass. */
  const waitFor = (userId: string, to: string, seconds: number, req: FastifyRequest) =>
    new Promise<void>((resolve) => {
      const k = key(userId, to);
      const set = waiters.get(k) ?? new Set();
      waiters.set(k, set);
      const done = () => {
        clearTimeout(timer);
        set.delete(done);
        if (!set.size) waiters.delete(k);
        resolve();
      };
      const timer = setTimeout(done, seconds * 1000);
      set.add(done);
      req.raw.on('close', done);
    });

  const prune = setInterval(() => {
    store.pruneItems(new Date()).catch(() => {});
    const now = Date.now();
    for (const [c, v] of codes) if (v.exp < now) codes.delete(c);
  }, 60_000);
  prune.unref();
  app.addHook('onClose', async () => clearInterval(prune));

  async function device(req: FastifyRequest, reply: FastifyReply): Promise<Device | null> {
    const t = String(req.headers['x-kin-device'] ?? '');
    const d = t ? await store.deviceByToken(hashToken(t)) : null;
    if (!d) {
      reply.code(401).send({ error: 'unknown_device' });
      return null;
    }
    return d;
  }

  /** The phone (a signed-in person) or a linked laptop, for routes both use. */
  async function either(req: FastifyRequest, reply: FastifyReply): Promise<{ userId: string; me: string; device: Device | null } | null> {
    if (req.headers['x-kin-device']) {
      const d = await device(req, reply);
      return d ? { userId: d.userId, me: d.id, device: d } : null;
    }
    const u = await auth(req, reply);
    return u ? { userId: u.id, me: 'phone', device: null } : null;
  }

  const view = (d: Device) => ({ id: d.id, name: d.name, os: d.os, online: isOnline(d.lastSeen), lastSeen: d.lastSeen, canWake: d.macs.length > 0, macs: d.macs, broadcast: d.broadcast });
  const itemView = (x: LinkItem) => ({ id: x.id, from: x.from, to: x.to, kind: x.kind, body: x.body, state: x.state, result: x.result, createdAt: x.createdAt, updatedAt: x.updatedAt });

  async function put(userId: string, from: string, to: string, kind: LinkItem['kind'], body: Record<string, unknown>, ttlMs: number, file?: Buffer) {
    const now = new Date();
    const item: LinkItem = { id: randomUUID(), userId, from, to, kind, body, state: 'queued', result: null, createdAt: now, updatedAt: now, expiresAt: new Date(now.getTime() + ttlMs) };
    await store.addItem(item, file);
    wake(userId, to);
    return item;
  }

  async function myDevice(userId: string, id: string) {
    return (await store.devicesOf(userId)).find((d) => d.id === id) ?? null;
  }

  // ---- Linking a laptop

  app.post('/laptop/pair', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if ((await store.devicesOf(u.id)).length >= 5) return reply.code(409).send({ error: 'too_many_devices' });
    let code = '';
    do code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    while (codes.has(code));
    codes.set(code, { userId: u.id, exp: Date.now() + CODE_MINUTES * 60_000 });
    return { code, minutes: CODE_MINUTES };
  });

  app.post<{ Body: { code?: string; name?: string; os?: string; macs?: string[]; broadcast?: string } }>('/laptop/hello', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = String(req.body?.code ?? '').replace(/\D/g, '');
    const hit = codes.get(code);
    if (!hit || hit.exp < Date.now()) return reply.code(400).send({ error: 'bad_code' });
    codes.delete(code);
    const token = `kd_${randomBytes(32).toString('base64url')}`;
    const d: Device = {
      id: randomUUID(),
      userId: hit.userId,
      name: String(req.body?.name ?? '').trim().slice(0, 60) || 'My laptop',
      os: String(req.body?.os ?? '').slice(0, 40),
      tokenHash: hashToken(token),
      macs: cleanMacs(req.body?.macs),
      broadcast: cleanIp(req.body?.broadcast),
      lastSeen: new Date(),
      createdAt: new Date(),
    };
    await store.addDevice(d);
    wake(hit.userId, 'phone');
    return { token, device: view(d) };
  });

  // ---- The phone's side

  app.get('/laptop/devices', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    return { devices: (await store.devicesOf(u.id)).map(view) };
  });

  app.patch<{ Params: { id: string }; Body: { name?: string } }>('/laptop/devices/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!(await myDevice(u.id, req.params.id))) return reply.code(404).send({ error: 'unknown_device' });
    const name = String(req.body?.name ?? '').trim().slice(0, 60);
    if (name) await store.updateDevice(req.params.id, { name });
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>('/laptop/devices/:id', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    if (!(await store.deleteDevice(u.id, req.params.id))) return reply.code(404).send({ error: 'unknown_device' });
    return reply.code(204).send();
  });

  app.post<{ Body: { device?: string; job?: unknown } }>('/laptop/jobs', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const d = await myDevice(u.id, String(req.body?.device ?? ''));
    if (!d) return reply.code(404).send({ error: 'unknown_device' });
    const c = checkJob(req.body?.job);
    if (!c.ok) return reply.code(400).send({ error: 'refused', say: c.why });
    const item = await put(u.id, 'phone', d.id, 'job', c.job as Record<string, unknown>, JOB_WAIT_MINUTES * 60_000);
    return { item: itemView(item), note: offlineNote(d.name, d.lastSeen, d.macs.length > 0) };
  });

  app.get<{ Querystring: { limit?: string } }>('/laptop/items', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    return { items: (await store.recentItems(u.id, Math.min(100, Number(req.query.limit) || 30))).map(itemView) };
  });

  app.get<{ Params: { id: string } }>('/laptop/items/:id', async (req, reply) => {
    const who = await either(req, reply);
    if (!who) return;
    const x = await store.getItem(req.params.id);
    if (!x || x.userId !== who.userId) return reply.code(404).send({ error: 'unknown_item' });
    return itemView(x);
  });

  app.post<{ Params: { id: string } }>('/laptop/items/:id/cancel', async (req, reply) => {
    const u = await auth(req, reply);
    if (!u) return;
    const x = await store.getItem(req.params.id);
    if (!x || x.userId !== u.id) return reply.code(404).send({ error: 'unknown_item' });
    if (x.state === 'queued' || x.state === 'taken' || x.state === 'working') {
      await store.updateItem(x.id, { state: 'expired', result: 'Stopped from the phone.' });
      // A running job hears about it on its next report.
    }
    return { ok: true };
  });

  // ---- Both sides: things for me, sending across, files

  /** Anything waiting for me. With ?wait=25 it holds the answer until something arrives. */
  app.get<{ Querystring: { wait?: string } }>('/laptop/inbox', async (req, reply) => {
    const who = await either(req, reply);
    if (!who) return;
    if (who.device) await store.updateDevice(who.device.id, { lastSeen: new Date() });
    const wait = Math.min(25, Math.max(0, Number(req.query.wait) || 0));
    let items = await store.pendingFor(who.userId, who.me, new Date());
    if (!items.length && wait) {
      await waitFor(who.userId, who.me, wait, req);
      items = await store.pendingFor(who.userId, who.me, new Date());
    }
    for (const x of items) await store.updateItem(x.id, { state: x.kind === 'job' ? 'taken' : 'seen' });
    if (who.device && items.some((x) => x.kind === 'job')) wake(who.userId, 'phone');
    return { items: items.map(itemView), now: new Date() };
  });

  /** Clipboard, a note or a link to the other side. The laptop sends to the phone; the phone names the laptop. */
  app.post<{ Body: { device?: string; kind?: string; text?: string } }>('/laptop/send', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (req, reply) => {
    const who = await either(req, reply);
    if (!who) return;
    const kind = (['clip', 'text', 'link'] as const).find((k) => k === req.body?.kind);
    const text = String(req.body?.text ?? '').slice(0, 20_000);
    if (!kind || !text.trim()) return reply.code(400).send({ error: 'bad_send' });
    if (kind === 'link' && !/^https?:\/\/\S+$/i.test(text.trim())) return reply.code(400).send({ error: 'bad_link' });
    let to = 'phone';
    if (!who.device) {
      const d = await myDevice(who.userId, String(req.body?.device ?? ''));
      if (!d) return reply.code(404).send({ error: 'unknown_device' });
      to = d.id;
    }
    // Only the newest clipboard matters: older ones still waiting are dropped.
    if (kind === 'clip') for (const x of await store.pendingFor(who.userId, to, new Date())) if (x.kind === 'clip') await store.updateItem(x.id, { state: 'expired' });
    const item = await put(who.userId, who.me, to, kind, { text }, SEND_WAIT_HOURS * 3600_000);
    return { item: itemView(item) };
  });

  /** Reports how a job is going (laptop), as many times as it likes. */
  app.post<{ Params: { id: string }; Body: { state?: string; result?: string; data?: unknown } }>('/laptop/items/:id/state', async (req, reply) => {
    const d = await device(req, reply);
    if (!d) return;
    const x = await store.getItem(req.params.id);
    if (!x || x.userId !== d.userId || x.to !== d.id) return reply.code(404).send({ error: 'unknown_item' });
    if (x.state === 'expired') return { stop: true };
    const state = (['working', 'done', 'failed', 'refused'] as const).find((s) => s === req.body?.state);
    if (!state) return reply.code(400).send({ error: 'bad_state' });
    const body = req.body?.data !== undefined ? { ...x.body, data: req.body.data } : undefined;
    await store.updateItem(x.id, { state, result: String(req.body?.result ?? '').slice(0, 4000) || null, body });
    wake(d.userId, 'phone');
    return { stop: false };
  });

  await app.register(async (raw) => {
    raw.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: MAX_FILE }, (_req, body, done) => done(null, body));
    raw.post<{ Querystring: { device?: string; name?: string; type?: string; job?: string } }>('/laptop/files', { bodyLimit: MAX_FILE, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
      const who = await either(req, reply);
      if (!who) return;
      const data = req.body as Buffer;
      if (!Buffer.isBuffer(data) || !data.length) return reply.code(400).send({ error: 'empty_file' });
      const name = String(req.query.name ?? 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 180) || 'file';
      const type = /^[\w.+-]+\/[\w.+-]+$/.test(String(req.query.type ?? '')) ? String(req.query.type) : 'application/octet-stream';
      let to = 'phone';
      if (!who.device) {
        const d = await myDevice(who.userId, String(req.query.device ?? ''));
        if (!d) return reply.code(404).send({ error: 'unknown_device' });
        to = d.id;
      }
      const item = await put(who.userId, who.me, to, 'file', { name, type, size: data.length, job: req.query.job ?? null }, SEND_WAIT_HOURS * 3600_000, data);
      return { item: itemView(item) };
    });
  });

  app.get<{ Params: { id: string } }>('/laptop/files/:id', async (req, reply) => {
    const who = await either(req, reply);
    if (!who) return;
    const x = await store.getItem(req.params.id);
    if (!x || x.userId !== who.userId || x.kind !== 'file' || (x.to !== who.me && x.from !== who.me)) return reply.code(404).send({ error: 'unknown_file' });
    const data = await store.itemFile(x.id);
    if (!data) return reply.code(410).send({ error: 'file_gone' });
    const name = String(x.body.name ?? 'file');
    return reply
      .header('content-type', String(x.body.type ?? 'application/octet-stream'))
      .header('content-disposition', `attachment; filename="${name.replace(/"/g, '')}"`)
      .send(data);
  });

  // ---- The laptop's side

  app.put<{ Body: { name?: string; os?: string; macs?: string[]; broadcast?: string } }>('/laptop/me', async (req, reply) => {
    const d = await device(req, reply);
    if (!d) return;
    await store.updateDevice(d.id, { lastSeen: new Date(), os: req.body?.os ? String(req.body.os).slice(0, 40) : undefined, macs: req.body?.macs ? cleanMacs(req.body.macs) : undefined, broadcast: cleanIp(req.body?.broadcast) ?? undefined });
    return view({ ...d, lastSeen: new Date() });
  });

  app.delete('/laptop/me', async (req, reply) => {
    const d = await device(req, reply);
    if (!d) return;
    await store.deleteDevice(d.userId, d.id);
    return reply.code(204).send();
  });
}

function cleanMacs(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map((m) => String(m).toLowerCase().replace(/-/g, ':')).filter((m) => /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(m) && m !== '00:00:00:00:00:00'))].slice(0, 4);
}

function cleanIp(v: unknown): string | null {
  const s = String(v ?? '');
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(s) ? s : null;
}
