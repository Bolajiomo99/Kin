import type { Txn } from './pure.ts';

// Mono gives a read-only view of the person's own bank account (balance and history). The person
// links it once in Mono's own window; Kin keeps only the account id, sealed. Mono never moves money here.

const BASE = 'https://api.withmono.com/v2';

export type Mono = { secret: string; f: typeof fetch };

async function call<T>(m: Mono, path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const r = await m.f(`${BASE}${path}`, {
    method: init?.method ?? 'GET',
    headers: { 'mono-sec-key': m.secret, accept: 'application/json', ...(init?.body ? { 'content-type': 'application/json' } : {}) },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const j = (await r.json().catch(() => ({}))) as { data?: T; message?: string };
  if (!r.ok) throw new Error(`mono_${r.status}${j.message ? `:${j.message}` : ''}`);
  return j.data as T;
}

/** Turns the one-time code from Mono's link window into an account id. */
export async function monoExchange(m: Mono, code: string): Promise<string> {
  const d = await call<{ id: string }>(m, '/accounts/auth', { method: 'POST', body: { code } });
  if (!d?.id) throw new Error('mono_no_account');
  return d.id;
}

/** Balance in naira (Mono reports kobo). */
export async function monoBalance(m: Mono, id: string): Promise<{ balance: number; currency: string }> {
  const d = await call<{ balance: number; currency?: string }>(m, `/accounts/${encodeURIComponent(id)}/balance`);
  return { balance: Math.round(Number(d.balance)) / 100, currency: d.currency ?? 'NGN' };
}

const dmy = (d: Date) => `${String(d.getUTCDate()).padStart(2, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${d.getUTCFullYear()}`;

export async function monoTransactions(m: Mono, id: string, days = 60, now = new Date()): Promise<Txn[]> {
  const start = new Date(now.getTime() - days * 86_400_000);
  const rows = await call<{ id?: string; _id?: string; narration?: string; amount: number; type: string; balance?: number; date: string; currency?: string }[]>(
    m,
    `/accounts/${encodeURIComponent(id)}/transactions?paginate=false&start=${dmy(start)}&end=${dmy(now)}`,
  );
  return (rows ?? []).map((r) => ({
    id: `mono:${r.id ?? r._id ?? `${r.date}:${r.amount}`}`,
    at: new Date(r.date).toISOString(),
    type: r.type === 'credit' ? 'credit' : 'debit',
    amount: Math.abs(Number(r.amount)) / 100,
    narration: (r.narration ?? '').trim() || (r.type === 'credit' ? 'Money in' : 'Money out'),
    balance: r.balance != null ? Number(r.balance) / 100 : null,
    currency: r.currency ?? 'NGN',
    source: 'bank' as const,
  }));
}

export const monoUnlink = (m: Mono, id: string) => call(m, `/accounts/${encodeURIComponent(id)}/unlink`, { method: 'POST' }).catch(() => null);
