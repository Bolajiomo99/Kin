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
};

/** One money send. `ref` is unique, so the same send can never go out twice. */
export type SightSend = {
  ref: string;
  userId: string;
  amountNgn: number;
  payee: string; // bank code + account number
  payeeName: string;
  status: 'waiting' | 'charging' | 'sending' | 'sent' | 'failed';
  detail: string | null;
  createdAt: Date;
};

export const emptySight = (): SightProfile => ({ phone: null, pinHash: null, caregivers: [], lastLat: null, lastLon: null, lastAt: null, cardSealed: null, payees: [] });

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
  getSight(userId: string): Promise<SightProfile | null>;
  /** Merges the change in and returns the whole record. Fails with 'phone_taken' if another user has that phone. */
  putSight(userId: string, patch: Partial<SightProfile>): Promise<SightProfile>;
  sightByPhone(phone: string): Promise<{ userId: string; profile: SightProfile } | null>;
  /** Records a send once. Returns false when that ref already exists. */
  createSend(send: SightSend): Promise<boolean>;
  getSend(ref: string): Promise<SightSend | null>;
  updateSend(ref: string, patch: Partial<Pick<SightSend, 'status' | 'detail'>>): Promise<void>;
  /** Sends that went out or are still going, since a time, for the daily limit. */
  sendsSince(userId: string, since: Date): Promise<SightSend[]>;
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
];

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
      (await pool.query("select * from sight_sends where user_id = $1 and created_at >= $2 and status <> 'failed'", [id, since])).rows.map(toSend),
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
  return {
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
    sendsSince: async (id, since) => [...sends.values()].filter((x) => x.userId === id && x.createdAt >= since && x.status !== 'failed'),
  };
}
