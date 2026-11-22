import pg from 'pg';
import { randomUUID } from 'node:crypto';

// Where accounts live. Postgres in production, an in-memory copy for tests.

export type User = { id: string; email: string; name: string; password: string; createdAt: Date };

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
];

export async function pgStore(url: string): Promise<Store> {
  const pool = new pg.Pool({ connectionString: url, max: 10, ssl: /sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined });
  for (const m of MIGRATIONS) await pool.query(m);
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
  };
}

export function memoryStore(): Store {
  const users = new Map<string, User>();
  const kin = new Map<string, unknown>();
  const google = new Map<string, { refresh: string; email: string | null }>();
  const balance = new Map<string, number>();
  const refs = new Set<string>();
  return {
    async createUser(u) {
      if ([...users.values()].some((x) => x.email === u.email)) return null;
      const user = { ...u, id: randomUUID(), createdAt: new Date() };
      users.set(user.id, user);
      return user;
    },
    userByEmail: async (email) => [...users.values()].find((u) => u.email === email) ?? null,
    userById: async (id) => users.get(id) ?? null,
    deleteUser: async (id) => void (users.delete(id), kin.delete(id), google.delete(id)),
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
  };
}
