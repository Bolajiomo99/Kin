import * as WebBrowser from 'expo-web-browser';
import { api } from './api';
import { KinOverlay } from '../../modules/kin-overlay';

// Money care on the phone: talks to the server, links the bank (read-only, through Mono's own page),
// and passes the bank alerts the phone hears to Kin so it can explain them and spot strange charges.

export type Category = 'food' | 'airtime' | 'transport' | 'bills' | 'charges' | 'transfer' | 'shopping' | 'health' | 'school' | 'cash' | 'salary' | 'other';
export type Txn = { id: string; at: string; type: 'debit' | 'credit'; amount: number; narration: string; balance: number | null; currency?: string; source: 'bank' | 'alert' };
export type Flag = { txnId: string; why: 'night' | 'big_new' | 'twice' | 'foreign' | 'unusual'; speech: string; level: 'warn' | 'danger' };
export type Week = { came: number; went: number; charges: number; biggest: Category | null; biggestAmount: number; lastWeekWent: number; count: number };
export type Bill = { name: string; amount: number; every: 'month'; next: string; seen: number };
export type GoalPlan = { left: number; pct: number; weekly: number | null; weeksLeft: number | null; onTrack: boolean; done: boolean };
export type Goal = { id: string; name: string; target: number; saved: number; by: string | null; createdAt: string; plan?: GoalPlan };
export type LockCore = { on: boolean; above: number; trusted: { name: string; phone: string } | null };
export type Lock = LockCore & { pending?: LockCore | null; pendingAt?: string | null };
export type CareSummary = {
  linked: boolean;
  balance: number | null;
  checkedAt: string | null;
  week: Week;
  weekSpeech: string;
  flags: Flag[];
  bills: Bill[];
  goals: Goal[];
  lock: Lock;
  recent: Txn[];
};

export const naira = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`;

export const careApi = {
  status: () => api<{ bank: boolean; publicKey: string | null; linked: boolean; sms: boolean }>('/care/status'),
  summary: (refresh = false) => api<CareSummary>(`/care/summary${refresh ? '?refresh=1' : ''}`),
  link: (code: string) => api<{ ok: true }>('/care/link', { body: { code } }),
  unlink: () => api('/care/link', { method: 'DELETE' }),
  alert: (text: string, at?: string) => api<{ ok: boolean; txn?: Txn; flags?: Flag[]; speech?: string }>('/care/alert', { body: { text, at } }),
  seen: (ids: string[]) => api('/care/flags/seen', { body: { ids } }),
  goals: (goals: Goal[]) => api<{ goals: Goal[] }>('/care/goals', { method: 'PUT', body: { goals: goals.map(({ plan: _p, ...g }) => g) } }),
  lock: (l: Partial<LockCore>) => api<{ lock: Lock; waitsUntil: string | null }>('/care/lock', { method: 'PUT', body: l }),
  askSecondYes: (token: string) => api<{ needed: boolean; id?: string; status?: 'waiting' | 'yes' | 'no'; trusted?: string }>('/care/approval', { body: { token } }),
  approval: (id: string) => api<{ status: 'waiting' | 'yes' | 'no' | 'expired' }>(`/care/approval/${encodeURIComponent(id)}`),
};

/** Opens Mono's own page so the person picks their bank and signs in there. Kin only gets read access. */
export async function linkBank(publicKey: string): Promise<'linked' | 'cancelled' | 'failed'> {
  const back = 'kin://money-linked';
  const url = `https://connect.withmono.com/?key=${encodeURIComponent(publicKey)}&scope=auth&redirect_url=${encodeURIComponent(back)}`;
  const r = await WebBrowser.openAuthSessionAsync(url, back);
  if (r.type !== 'success') return 'cancelled';
  const code = /[?&]code=([^&]+)/.exec(r.url)?.[1];
  if (!code) return 'failed';
  try {
    await careApi.link(decodeURIComponent(code));
    return 'linked';
  } catch {
    return 'failed';
  }
}

/**
 * Waits for the trusted person's yes (they get a text with a link). Gives up after `minutes`.
 * `onTick` hears each check so the screen can say it is still waiting.
 */
export async function waitForSecondYes(id: string, minutes = 15, onTick?: (i: number) => void): Promise<'yes' | 'no' | 'expired'> {
  const end = Date.now() + minutes * 60_000;
  for (let i = 0; Date.now() < end; i++) {
    onTick?.(i);
    const r = await careApi.approval(id).catch(() => null);
    if (r?.status === 'yes' || r?.status === 'no' || r?.status === 'expired') return r.status;
    await new Promise((res) => setTimeout(res, 5000));
  }
  return 'expired';
}

/** Sends the bank alerts the phone caught (while Kin was closed too) to money care; gives what to say. */
export async function pumpBankAlerts(): Promise<{ speech: string; danger: boolean }[]> {
  const list = KinOverlay?.takeBankAlerts?.() ?? [];
  const out: { speech: string; danger: boolean }[] = [];
  for (const a of list.slice(-20)) {
    const r = await careApi.alert(a.text, new Date(a.at).toISOString()).catch(() => null);
    if (r?.ok && r.speech) out.push({ speech: r.speech, danger: !!r.flags?.some((f) => f.level === 'danger') });
  }
  return out;
}

const CATEGORY_WORDS: Record<Category, string> = {
  food: 'food',
  airtime: 'airtime and data',
  transport: 'transport',
  bills: 'bills',
  charges: 'bank charges',
  transfer: 'transfers',
  shopping: 'shopping',
  health: 'health',
  school: 'school',
  cash: 'cash',
  salary: 'salary',
  other: 'other things',
};
export const categoryWords = (c: Category | null) => (c ? CATEGORY_WORDS[c] : 'nothing yet');
