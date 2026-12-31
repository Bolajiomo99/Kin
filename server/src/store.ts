import pg from 'pg';
import { randomUUID } from 'node:crypto';

// Where accounts live. Postgres in production, an in-memory copy for tests.

export type User = { id: string; email: string; name: string; password: string; createdAt: Date };

/** A person who trusts this user and is told about SOS and falls. */
export type Caregiver = { name: string; phone: string };

/** Kin Sight's server-side record for one user. */
export type SightProfile = {
  /** Phone number in +234... form, for the USSD menu and the phone line. */
  phone: string | null;
  /** Hash of the phone-line PIN. Never the PIN itself. */
  pinHash: string | null;
  caregivers: Caregiver[];
  /** Where the phone last was, only kept so an SOS from USSD can say where. */
  lastLat: number | null;
  lastLon: number | null;
  lastAt: Date | null;
  /** Paystack's reusable card, sealed, so later payments need no card screen. */
  cardSealed: string | null;
  /** Bank accounts already paid, so first-time payees get the safer limit. */
  payees: string[];
  /** Smile ID's user id from the face enrolment, so later checks match the same face. */
  faceUserId: string | null;
  /** The voiceprint from Picovoice Eagle, sealed. */
  voiceSealed: string | null;
};

/** One money send. `ref` is unique, so the same send can never go out twice. */
export type SightSend = {
  ref: string;
  userId: string;
  amountNgn: number;
  payee: string; // bank code + account number
  payeeName: string;
  // refunding: the money could not reach them, so it is going back to the card. refunded: it is back.
  status: 'waiting' | 'charging' | 'sending' | 'sent' | 'failed' | 'refunding' | 'refunded';
  detail: string | null;
  createdAt: Date;
};

/** A laptop (or desktop) linked to a Kin account. Its token is only ever stored hashed. */
export type Device = {
  id: string;
  userId: string;
  name: string;
  os: string;
  tokenHash: string;
  /** Network cards and the broadcast address, so the phone can wake it on the same Wi-Fi. */
  macs: string[];
  broadcast: string | null;
  lastSeen: Date | null;
  createdAt: Date;
};

/**
 * One thing passed between the phone and a laptop: a job for the laptop, or something sent
 * across (clipboard, text, link, file). `to` is 'phone' or a device id.
 */
export type LinkItem = {
  id: string;
  userId: string;
  from: string;
  to: string;
  kind: 'job' | 'clip' | 'text' | 'link' | 'file';
  body: Record<string, unknown>;
  state: 'queued' | 'taken' | 'working' | 'done' | 'failed' | 'refused' | 'expired' | 'seen';
  result: string | null;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
};

export const emptySight = (): SightProfile => ({ phone: null, pinHash: null, caregivers: [], lastLat: null, lastLon: null, lastAt: null, cardSealed: null, payees: [], faceUserId: null, voiceSealed: null });

export interface Store {
  createUser(u: { email: string; name: string; password: string }): Promise<User | null>; // null = email taken
  userByEmail(email: string): Promise<User | null>;
  userById(id: string): Promise<User | null>;
  deleteUser(id: string): Promise<void>;
  getKin(userId: string): Promise<unknown | null>;
  putKin(userId: string, snapshot: unknown): Promise<void>;
  getGoogle(userId: string): Promise<{ refresh: string; email: string | null } | null>;
  putGoogle(userId: string, refresh: string, email: string | null): Promise<void>;
  deleteGoogle(userId: string): Promise<void>;
  /** Balance in thousandths of a credit. */
  credits(userId: string): Promise<number>;
  /** Adds (or takes, if negative) credits once per ref. Returns false if that ref was already used. */
  addCredits(userId: string, ref: string, milli: number, kind: string): Promise<boolean>;
  /** Takes credits for an answer. Returns the new balance. */
  spendCredits(userId: string, milli: number): Promise<number>;
  /** Small per-user JSON records by kind (jobs, money care, approvals…). */
  getDoc<T = unknown>(userId: string, kind: string): Promise<T | null>;
  putDoc(userId: string, kind: string, data: unknown): Promise<void>;
  getSight(userId: string): Promise<SightProfile | null>;
  /** Merges the change in and returns the whole record. Fails with 'phone_taken' if another user has that phone. */
  putSight(userId: string, patch: Partial<SightProfile>): Promise<SightProfile>;
  sightByPhone(phone: string): Promise<{ userId: string; profile: SightProfile } | null>;
  /** Records a send once. Returns false when that ref already exists. */
  createSend(send: SightSend): Promise<boolean>;
  getSend(ref: string): Promise<SightSend | null>;
  updateSend(ref: string, patch: Partial<Pick<SightSend, 'status' | 'detail'>>): Promise<void>;
  /** Sends that still need work: not finished, or sent but not yet confirmed by the bank. Oldest first. */
  openSends(since: Date): Promise<SightSend[]>;
  /** Sends that went out or are still going, since a time, for the daily limit. */
  sendsSince(userId: string, since: Date): Promise<SightSend[]>;
  addDevice(d: Device): Promise<void>;
  deviceByToken(tokenHash: string): Promise<Device | null>;
  devicesOf(userId: string): Promise<Device[]>;
  updateDevice(id: string, patch: Partial<Pick<Device, 'name' | 'macs' | 'broadcast' | 'lastSeen' | 'os'>>): Promise<void>;
  deleteDevice(userId: string, id: string): Promise<boolean>;
  addItem(item: LinkItem, file?: Buffer | null): Promise<void>;
  getItem(id: string): Promise<LinkItem | null>;
  /** Queued items for 'phone' or a device that haven't expired, oldest first. */
  pendingFor(userId: string, to: string, now: Date): Promise<LinkItem[]>;
  /** Recent items either way, newest first, for the phone's laptop screen. */
  recentItems(userId: string, limit: number): Promise<LinkItem[]>;
  updateItem(id: string, patch: Partial<Pick<LinkItem, 'state' | 'result' | 'body'>>): Promise<void>;
  itemFile(id: string): Promise<Buffer | null>;
  /** Drops expired items and old files. */
  pruneItems(now: Date): Promise<void>;
}

const MIGRATIONS = [
  `create table if not exists users (
     id uuid primary key,
     email text not null unique,
     name text not null default '',
     password text not null,
     created_at timestamptz not null default now()
   )`,
  `create table if not exists kin_snapshots (
     user_id uuid primary key references users(id) on delete cascade,
     data jsonb not null,
     updated_at timestamptz not null default now()
   )`,
  `create table if not exists google_links (
     user_id uuid primary key references users(id) on delete cascade,
     refresh_sealed text not null,
     email text,
     updated_at timestamptz not null default now()
   )`,
  `create table if not exists credit_balances (
     user_id uuid primary key references users(id) on delete cascade,
     milli bigint not null default 0
   )`,
  `create table if not exists credit_events (
     ref text primary key,
     user_id uuid references users(id) on delete set null,
     milli bigint not null,
     kind text not null,
     created_at timestamptz not null default now()
   )`,
  `create table if not exists sight_profiles (
     user_id uuid primary key references users(id) on delete cascade,
     phone text unique,
     data jsonb not null default '{}'::jsonb,
     updated_at timestamptz not null default now()
   )`,
  `create table if not exists sight_sends (
     ref text primary key,
     user_id uuid references users(id) on delete cascade,
     amount_ngn integer not null,
     payee text not null,
     payee_name text not null,
     status text not null,
     detail text,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists sight_sends_user on sight_sends (user_id, created_at)`,
  `create table if not exists user_docs (
     user_id uuid not null references users(id) on delete cascade,
     kind text not null,
     data jsonb not null,
     updated_at timestamptz not null default now(),
     primary key (user_id, kind)
   )`,
  `create table if not exists devices (
     id uuid primary key,
     user_id uuid not null references users(id) on delete cascade,
     name text not null,
     os text not null default '',
     token_hash text not null unique,
     macs jsonb not null default '[]'::jsonb,
     broadcast text,
     last_seen timestamptz,
     created_at timestamptz not null default now()
   )`,
  `create table if not exists link_items (
     id uuid primary key,
     user_id uuid not null references users(id) on delete cascade,
     from_id text not null,
     to_id text not null,
     kind text not null,
     body jsonb not null default '{}'::jsonb,
     state text not null,
     result text,
     file bytea,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now(),
     expires_at timestamptz not null
   )`,
  `create index if not exists link_items_to on link_items (user_id, to_id, state, created_at)`,
];

const toDevice = (r: Record<string, any>): Device => ({
  id: r.id, userId: r.user_id, name: r.name, os: r.os, tokenHash: r.token_hash, macs: r.macs ?? [], broadcast: r.broadcast ?? null,
  lastSeen: r.last_seen ? new Date(r.last_seen) : null, createdAt: new Date(r.created_at),
});
const toItem = (r: Record<string, any>): LinkItem => ({
  id: r.id, userId: r.user_id, from: r.from_id, to: r.to_id, kind: r.kind, body: r.body ?? {}, state: r.state, result: r.result ?? null,
  createdAt: new Date(r.created_at), updatedAt: new Date(r.updated_at), expiresAt: new Date(r.expires_at),
});
const ITEM_COLS = 'id, user_id, from_id, to_id, kind, body, state, result, created_at, updated_at, expires_at';

const toProfile = (data: Record<string, unknown> | null | undefined, phone: string | null): SightProfile => {
  const d = { ...emptySight(), ...(data ?? {}) } as SightProfile & { lastAt: unknown };
  return { ...d, phone, lastAt: d.lastAt ? new Date(String(d.lastAt)) : null };
};
const toSend = (r: Record<string, any>): SightSend => ({
  ref: r.ref, userId: r.user_id, amountNgn: Number(r.amount_ngn), payee: r.payee, payeeName: r.payee_name, status: r.status, detail: r.detail ?? null, createdAt: new Date(r.created_at),
});

export async function pgStore(url: string): Promise<Store> {
  const pool = new pg.Pool({ connectionString: url, max: 10, ssl: /sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined });
  for (const m of MIGRATIONS) await pool.query(m);
  async function getSight(id: string): Promise<SightProfile | null> {
    const r = (await pool.query('select phone, data from sight_profiles where user_id = $1', [id])).rows[0];
    return r ? toProfile(r.data, r.phone) : null;
  }
  const row = (r: pg.QueryResult) => (r.rows[0] ? { id: r.rows[0].id, email: r.rows[0].email, name: r.rows[0].name, password: r.rows[0].password, createdAt: r.rows[0].created_at } : null);
  return {
    async createUser(u) {
      const r = await pool.query('insert into users (id, email, name, password) values ($1, $2, $3, $4) on conflict (email) do nothing returning *', [randomUUID(), u.email, u.name, u.password]);
      return row(r);
    },
    userByEmail: async (email) => row(await pool.query('select * from users where email = $1', [email])),
    userById: async (id) => row(await pool.query('select * from users where id = $1', [id])),
    deleteUser: async (id) => void (await pool.query('delete from users where id = $1', [id])),
    getKin: async (id) => (await pool.query('select data from kin_snapshots where user_id = $1', [id])).rows[0]?.data ?? null,
    putKin: async (id, data) =>
      void (await pool.query('insert into kin_snapshots (user_id, data) values ($1, $2) on conflict (user_id) do update set data = excluded.data, updated_at = now()', [id, JSON.stringify(data)])),
    async getGoogle(id) {
      const r = (await pool.query('select refresh_sealed, email from google_links where user_id = $1', [id])).rows[0];
      return r ? { refresh: r.refresh_sealed, email: r.email } : null;
    },
    putGoogle: async (id, refresh, email) =>
      void (await pool.query(
        'insert into google_links (user_id, refresh_sealed, email) values ($1, $2, $3) on conflict (user_id) do update set refresh_sealed = excluded.refresh_sealed, email = excluded.email, updated_at = now()',
        [id, refresh, email],
      )),
    deleteGoogle: async (id) => void (await pool.query('delete from google_links where user_id = $1', [id])),
    credits: async (id) => Number((await pool.query('select milli from credit_balances where user_id = $1', [id])).rows[0]?.milli ?? 0),
    async addCredits(id, ref, milli, kind) {
      const c = await pool.connect();
      try {
        await c.query('begin');
        const r = await c.query('insert into credit_events (ref, user_id, milli, kind) values ($1, $2, $3, $4) on conflict (ref) do nothing', [ref, id, milli, kind]);
        if (r.rowCount) await c.query('insert into credit_balances (user_id, milli) values ($1, $2) on conflict (user_id) do update set milli = credit_balances.milli + excluded.milli', [id, milli]);
        await c.query('commit');
        return !!r.rowCount;
      } catch (e) {
        await c.query('rollback').catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
    async spendCredits(id, milli) {
      const r = await pool.query('insert into credit_balances (user_id, milli) values ($1, $2) on conflict (user_id) do update set milli = credit_balances.milli + excluded.milli returning milli', [id, -milli]);
      return Number(r.rows[0].milli);
    },
    getDoc: async (id, kind) => (await pool.query('select data from user_docs where user_id = $1 and kind = $2', [id, kind])).rows[0]?.data ?? null,
    putDoc: async (id, kind, data) =>
      void (await pool.query('insert into user_docs (user_id, kind, data) values ($1, $2, $3) on conflict (user_id, kind) do update set data = excluded.data, updated_at = now()', [id, kind, JSON.stringify(data)])),
    getSight,
    async putSight(id, patch) {
      const cur = (await getSight(id)) ?? emptySight();
      const next = { ...cur, ...patch };
      const { phone, ...data } = next;
      try {
        await pool.query(
          'insert into sight_profiles (user_id, phone, data) values ($1, $2, $3) on conflict (user_id) do update set phone = excluded.phone, data = excluded.data, updated_at = now()',
          [id, phone, JSON.stringify(data)],
        );
      } catch (e) {
        if ((e as { code?: string }).code === '23505') throw new Error('phone_taken');
        throw e;
      }
      return next;
    },
    async sightByPhone(phone) {
      const r = (await pool.query('select user_id, phone, data from sight_profiles where phone = $1', [phone])).rows[0];
      return r ? { userId: r.user_id, profile: toProfile(r.data, r.phone) } : null;
    },
    async createSend(x) {
      const r = await pool.query(
        'insert into sight_sends (ref, user_id, amount_ngn, payee, payee_name, status, detail, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (ref) do nothing',
        [x.ref, x.userId, x.amountNgn, x.payee, x.payeeName, x.status, x.detail, x.createdAt],
      );
      return !!r.rowCount;
    },
    async getSend(ref) {
      const r = (await pool.query('select * from sight_sends where ref = $1', [ref])).rows[0];
      return r ? toSend(r) : null;
    },
    updateSend: async (ref, p) => void (await pool.query('update sight_sends set status = coalesce($2, status), detail = coalesce($3, detail) where ref = $1', [ref, p.status ?? null, p.detail ?? null])),
    sendsSince: async (id, since) =>
      (await pool.query("select * from sight_sends where user_id = $1 and created_at >= $2 and status not in ('failed', 'refunding', 'refunded')", [id, since])).rows.map(toSend),
    openSends: async (since) =>
      (await pool.query("select * from sight_sends where created_at >= $1 and (status in ('waiting', 'charging', 'sending', 'refunding') or (status = 'sent' and detail = 'pending')) order by created_at limit 200", [since])).rows.map(toSend),
    addDevice: async (d) =>
      void (await pool.query('insert into devices (id, user_id, name, os, token_hash, macs, broadcast, last_seen, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
        d.id, d.userId, d.name, d.os, d.tokenHash, JSON.stringify(d.macs), d.broadcast, d.lastSeen, d.createdAt,
      ])),
    async deviceByToken(h) {
      const r = (await pool.query('select * from devices where token_hash = $1', [h])).rows[0];
      return r ? toDevice(r) : null;
    },
    devicesOf: async (id) => (await pool.query('select * from devices where user_id = $1 order by created_at', [id])).rows.map(toDevice),
    updateDevice: async (id, p) =>
      void (await pool.query('update devices set name = coalesce($2, name), macs = coalesce($3, macs), broadcast = coalesce($4, broadcast), last_seen = coalesce($5, last_seen), os = coalesce($6, os) where id = $1', [
        id, p.name ?? null, p.macs ? JSON.stringify(p.macs) : null, p.broadcast ?? null, p.lastSeen ?? null, p.os ?? null,
      ])),
    deleteDevice: async (uid, id) => !!(await pool.query('delete from devices where user_id = $1 and id = $2', [uid, id])).rowCount,
    addItem: async (x, file) =>
      void (await pool.query(`insert into link_items (${ITEM_COLS}, file) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [
        x.id, x.userId, x.from, x.to, x.kind, JSON.stringify(x.body), x.state, x.result, x.createdAt, x.updatedAt, x.expiresAt, file ?? null,
      ])),
    async getItem(id) {
      const r = (await pool.query(`select ${ITEM_COLS} from link_items where id = $1`, [id])).rows[0];
      return r ? toItem(r) : null;
    },
    pendingFor: async (uid, to, now) =>
      (await pool.query(`select ${ITEM_COLS} from link_items where user_id = $1 and to_id = $2 and state = 'queued' and expires_at > $3 order by created_at limit 50`, [uid, to, now])).rows.map(toItem),
    recentItems: async (uid, limit) => (await pool.query(`select ${ITEM_COLS} from link_items where user_id = $1 order by created_at desc limit $2`, [uid, limit])).rows.map(toItem),
    updateItem: async (id, p) =>
      void (await pool.query('update link_items set state = coalesce($2, state), result = coalesce($3, result), body = coalesce($4, body), updated_at = now() where id = $1', [
        id, p.state ?? null, p.result ?? null, p.body ? JSON.stringify(p.body) : null,
      ])),
    itemFile: async (id) => (await pool.query('select file from link_items where id = $1', [id])).rows[0]?.file ?? null,
    async pruneItems(now) {
      await pool.query("update link_items set state = 'expired', file = null where state = 'queued' and expires_at <= $1", [now]);
      await pool.query("delete from link_items where created_at < $1", [new Date(now.getTime() - 7 * 86400_000)]);
      await pool.query("update link_items set file = null where file is not null and created_at < $1", [new Date(now.getTime() - 86400_000)]);
    },
  };
}

export function memoryStore(): Store {
  const users = new Map<string, User>();
  const kin = new Map<string, unknown>();
  const google = new Map<string, { refresh: string; email: string | null }>();
  const balance = new Map<string, number>();
  const refs = new Set<string>();
  const sight = new Map<string, SightProfile>();
  const sends = new Map<string, SightSend>();
  const devices = new Map<string, Device>();
  const items = new Map<string, LinkItem>();
  const files = new Map<string, Buffer>();
  const docs = new Map<string, string>();
  return {
    getDoc: async (id, kind) => {
      const v = docs.get(`${id}:${kind}`);
      return v ? JSON.parse(v) : null;
    },
    putDoc: async (id, kind, data) => void docs.set(`${id}:${kind}`, JSON.stringify(data)),
    async createUser(u) {
      if ([...users.values()].some((x) => x.email === u.email)) return null;
      const user = { ...u, id: randomUUID(), createdAt: new Date() };
      users.set(user.id, user);
      return user;
    },
    userByEmail: async (email) => [...users.values()].find((u) => u.email === email) ?? null,
    userById: async (id) => users.get(id) ?? null,
    deleteUser: async (id) => void (users.delete(id), kin.delete(id), google.delete(id), sight.delete(id)),
    getKin: async (id) => kin.get(id) ?? null,
    putKin: async (id, d) => void kin.set(id, d),
    getGoogle: async (id) => google.get(id) ?? null,
    putGoogle: async (id, refresh, email) => void google.set(id, { refresh, email }),
    deleteGoogle: async (id) => void google.delete(id),
    credits: async (id) => balance.get(id) ?? 0,
    async addCredits(id, ref, milli) {
      if (refs.has(ref)) return false;
      refs.add(ref);
      balance.set(id, (balance.get(id) ?? 0) + milli);
      return true;
    },
    async spendCredits(id, milli) {
      balance.set(id, (balance.get(id) ?? 0) - milli);
      return balance.get(id)!;
    },
    getSight: async (id) => (sight.has(id) ? structuredClone(sight.get(id)!) : null),
    async putSight(id, patch) {
      const next = { ...(sight.get(id) ?? emptySight()), ...patch };
      if (next.phone && [...sight.entries()].some(([uid, p]) => uid !== id && p.phone === next.phone)) throw new Error('phone_taken');
      sight.set(id, next);
      return structuredClone(next);
    },
    async sightByPhone(phone) {
      const hit = [...sight.entries()].find(([, p]) => p.phone === phone);
      return hit ? { userId: hit[0], profile: structuredClone(hit[1]) } : null;
    },
    async createSend(x) {
      if (sends.has(x.ref)) return false;
      sends.set(x.ref, { ...x });
      return true;
    },
    getSend: async (ref) => (sends.has(ref) ? { ...sends.get(ref)! } : null),
    async updateSend(ref, p) {
      const cur = sends.get(ref);
      if (cur) sends.set(ref, { ...cur, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v != null)) });
    },
    sendsSince: async (id, since) => [...sends.values()].filter((x) => x.userId === id && x.createdAt >= since && !['failed', 'refunding', 'refunded'].includes(x.status)),
    openSends: async (since) => [...sends.values()].filter((x) => x.createdAt >= since && (['waiting', 'charging', 'sending', 'refunding'].includes(x.status) || (x.status === 'sent' && x.detail === 'pending'))).map((x) => ({ ...x })),
    addDevice: async (d) => void devices.set(d.id, { ...d }),
    deviceByToken: async (h) => ([...devices.values()].find((d) => d.tokenHash === h) ?? null),
    devicesOf: async (id) => [...devices.values()].filter((d) => d.userId === id).map((d) => ({ ...d })),
    async updateDevice(id, p) {
      const d = devices.get(id);
      if (d) devices.set(id, { ...d, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v != null)) });
    },
    async deleteDevice(uid, id) {
      const d = devices.get(id);
      if (!d || d.userId !== uid) return false;
      return devices.delete(id);
    },
    async addItem(x, file) {
      items.set(x.id, { ...x });
      if (file) files.set(x.id, file);
    },
    getItem: async (id) => (items.has(id) ? { ...items.get(id)! } : null),
    pendingFor: async (uid, to, now) =>
      [...items.values()].filter((x) => x.userId === uid && x.to === to && x.state === 'queued' && x.expiresAt > now).sort((a, b) => +a.createdAt - +b.createdAt).map((x) => ({ ...x })),
    recentItems: async (uid, limit) => [...items.values()].filter((x) => x.userId === uid).sort((a, b) => +b.createdAt - +a.createdAt).slice(0, limit).map((x) => ({ ...x })),
    async updateItem(id, p) {
      const x = items.get(id);
      if (x) items.set(id, { ...x, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v != null)), updatedAt: new Date() });
    },
    itemFile: async (id) => files.get(id) ?? null,
    async pruneItems(now) {
      for (const x of items.values()) if (x.state === 'queued' && x.expiresAt <= now) (x.state = 'expired'), files.delete(x.id);
    },
  };
}
