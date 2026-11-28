// Money care, the thinking part: reading bank alerts, a week in plain words, spotting strange
// charges, finding bills that come back every month, savings goal plans and the safety lock.
// No network here, so every rule can be tested.

export type Txn = {
  id: string;
  /** ISO date-time. */
  at: string;
  type: 'debit' | 'credit';
  /** Naira, whole or with kobo. Always positive; `type` says which way it went. */
  amount: number;
  narration: string;
  balance: number | null;
  currency?: string;
  source: 'bank' | 'alert';
};

export type Category = 'food' | 'airtime' | 'transport' | 'bills' | 'charges' | 'transfer' | 'shopping' | 'health' | 'school' | 'cash' | 'salary' | 'other';

const naira = (s: string) => Number(s.replace(/[,\s]/g, ''));

/**
 * Reads a Nigerian bank alert (SMS or app notification). Handles the common shapes:
 * "Acct:0123**89 Amt:NGN4,500.00 DR Desc:MTN AIRTIME Avail Bal:NGN79,750.00", "Debit Alert! ₦25,000 ...",
 * "You have received NGN120,000.00 from ...", "Credit Amt: 5,000.00 ... Bal: 10,000.00".
 */
export function parseAlert(text: string, now = new Date()): Omit<Txn, 'id'> | null {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const low = t.toLowerCase();
  const money = '(?:ngn|n|₦)\\s?([0-9][0-9,]*(?:\\.\\d{1,2})?)';
  // Balance first, so it is not mistaken for the amount.
  const balM = new RegExp(`(?:avail(?:able)?\\.?\\s*bal(?:ance)?|bal(?:ance)?|clr\\s*bal)\\s*[:=]?\\s*${money}`, 'i').exec(t);
  const withoutBal = balM ? t.replace(balM[0], ' ') : t;
  const amtM =
    new RegExp(`(?:amt|amount)\\s*[:=]?\\s*${money}`, 'i').exec(withoutBal) ??
    new RegExp(`(?:amt|amount)\\s*[:=]?\\s*([0-9][0-9,]*(?:\\.\\d{1,2})?)`, 'i').exec(withoutBal) ??
    new RegExp(money, 'i').exec(withoutBal);
  if (!amtM) return null;
  const amount = naira(amtM[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  let type: Txn['type'] | null = null;
  if (/\b(dr|debit(?:ed)?|withdrawal|you (?:sent|paid|spent)|purchase|pos)\b/i.test(t)) type = 'debit';
  if (/\b(cr|credit(?:ed)?|received|deposit|inflow|reversal)\b/i.test(t)) type = type && /\breversal\b/i.test(t) ? 'credit' : type ?? 'credit';
  if (!type) return null;
  const desc = /(?:desc(?:ription)?|narr(?:ation)?|rmk|remark|details?)\s*[:=]\s*([^:]+?)(?=\s+\w+\s*[:=]|$)/i.exec(t)?.[1] ?? /(?:from|to)\s+([A-Z][A-Za-z0-9 .&'-]{2,40})/.exec(t)?.[1] ?? '';
  const balance = balM ? naira(balM[1]) : null;
  const usd = /\b(usd|\$)\s?\d/i.test(low);
  return { at: now.toISOString(), type, amount, narration: desc.trim() || (type === 'debit' ? 'Money out' : 'Money in'), balance: Number.isFinite(balance) ? balance : null, currency: usd ? 'USD' : 'NGN', source: 'alert' };
}

const CATS: [Category, RegExp][] = [
  ['charges', /\b(sms ?alert|charge|fee|stamp duty|vat|maintenance|cot|levy|commission)\b/i],
  ['airtime', /\b(airtime|data|recharge|mtn|glo|airtel|9mobile|etisalat)\b/i],
  ['bills', /\b(dstv|gotv|startimes|nepa|phcn|ekedc|ikedc|aedc|electric|prepaid meter|power|water|rent|internet|spectranet|smile)\b/i],
  ['food', /\b(food|restaurant|eatery|chicken republic|kfc|domino|shoprite|market|bukka|kitchen|chops|bakery)\b/i],
  ['transport', /\b(uber|bolt|taxify|indrive|brt|transport|fuel|petrol|filling station|keke|okada)\b/i],
  ['health', /\b(pharmacy|hospital|clinic|chemist|medic|lab)\b/i],
  ['school', /\b(school|tuition|fees|university|college|waec|jamb)\b/i],
  ['cash', /\b(atm|cash ?withdrawal|withdrawal)\b/i],
  ['salary', /\b(salary|payroll|wages)\b/i],
  ['shopping', /\b(jumia|konga|pos|purchase|store|shop|mall|supermarket)\b/i],
  ['transfer', /\b(trf|transfer|nip|frm|to )\b/i],
];

export function categorize(narration: string): Category {
  for (const [c, re] of CATS) if (re.test(narration)) return c;
  return 'other';
}

const DAY = 86_400_000;
const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

export type Week = { came: number; went: number; charges: number; biggest: Category | null; biggestAmount: number; lastWeekWent: number; count: number };

/** The last seven days against the seven before. */
export function weekSummary(txns: Txn[], now = new Date()): Week {
  const end = now.getTime();
  const inWeek = (x: Txn, from: number) => {
    const t = Date.parse(x.at);
    return t > end - from * DAY && t <= end - (from - 7) * DAY;
  };
  const week = txns.filter((x) => inWeek(x, 7));
  const last = txns.filter((x) => inWeek(x, 14));
  const out = week.filter((x) => x.type === 'debit');
  const byCat = new Map<Category, number>();
  for (const x of out) {
    const c = categorize(x.narration);
    if (c === 'charges' || c === 'transfer') continue;
    byCat.set(c, (byCat.get(c) ?? 0) + x.amount);
  }
  let biggest: Category | null = null;
  let biggestAmount = 0;
  for (const [c, v] of byCat) if (v > biggestAmount) [biggest, biggestAmount] = [c, v];
  return {
    came: sum(week.filter((x) => x.type === 'credit').map((x) => x.amount)),
    went: sum(out.map((x) => x.amount)),
    charges: sum(out.filter((x) => categorize(x.narration) === 'charges').map((x) => x.amount)),
    biggest,
    biggestAmount: sum([biggestAmount]),
    lastWeekWent: sum(last.filter((x) => x.type === 'debit').map((x) => x.amount)),
    count: week.length,
  };
}

const ngn = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`;

export function weekSpeech(w: Week): string {
  if (!w.count) return 'Nothing came in or went out this week.';
  const parts = [`This week ${ngn(w.came)} came in and ${ngn(w.went)} went out.`];
  if (w.biggest) parts.push(`You spent most on ${w.biggest}, ${ngn(w.biggestAmount)}.`);
  if (w.charges > 0) parts.push(`Bank charges took ${ngn(w.charges)}.`);
  if (w.lastWeekWent > 0) parts.push(w.went < w.lastWeekWent ? 'You spent less than last week. Well done!' : w.went > w.lastWeekWent * 1.25 ? 'You spent more than last week.' : 'About the same as last week.');
  return parts.join(' ');
}

/** Who the money went to, simplified so "TRF/JOHN DOE/0123" and "Trf to John Doe" match. */
export function counterparty(narration: string) {
  return narration
    .toLowerCase()
    .replace(/\b(trf|nip|transfer|frm|from|to|pos|web|purchase|ref|via|payment|debit|credit)\b/g, ' ')
    .replace(/[0-9/\\|:*#-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export type Flag = { txnId: string; why: 'night' | 'big_new' | 'twice' | 'foreign' | 'unusual'; speech: string; level: 'warn' | 'danger' };

/**
 * Charges worth a second look. `history` is older money out, to learn what is normal for this person.
 * Rules: money out between midnight and 5 AM; a big amount to someone never paid before; the same
 * amount to the same place twice within 10 minutes; a foreign currency charge; anything over 4x the usual.
 */
export function strangeCharges(recent: Txn[], history: Txn[], tzOffsetMin = 60): Flag[] {
  const outs = history.filter((x) => x.type === 'debit');
  const usual = median(outs.map((x) => x.amount)) || 5000;
  const known = new Set(outs.map((x) => counterparty(x.narration)).filter(Boolean));
  const flags: Flag[] = [];
  const sorted = [...recent].filter((x) => x.type === 'debit').sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  sorted.forEach((x, i) => {
    const local = new Date(Date.parse(x.at) + tzOffsetMin * 60_000);
    const hour = local.getUTCHours();
    const who = counterparty(x.narration);
    const at = `${String(hour).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
    if (x.currency && x.currency !== 'NGN') flags.push({ txnId: x.id, why: 'foreign', level: 'danger', speech: `A charge in ${x.currency} of ${x.amount}. Did you buy something from abroad?` });
    else if (hour < 5 && x.amount >= 1000) flags.push({ txnId: x.id, why: 'night', level: 'danger', speech: `${ngn(x.amount)} went out at ${at}, while most people sleep. Was that you?` });
    else if (who && !known.has(who) && x.amount >= Math.max(20_000, usual * 3)) flags.push({ txnId: x.id, why: 'big_new', level: 'warn', speech: `${ngn(x.amount)} went to ${x.narration}, someone you have not paid before. Was that you?` });
    else if (x.amount >= Math.max(10_000, usual * 4)) flags.push({ txnId: x.id, why: 'unusual', level: 'warn', speech: `${ngn(x.amount)} went out. That is much more than you usually spend at once. Was that you?` });
    const prev = sorted[i - 1];
    if (prev && prev.amount === x.amount && counterparty(prev.narration) === who && Date.parse(x.at) - Date.parse(prev.at) <= 10 * 60_000)
      flags.push({ txnId: x.id, why: 'twice', level: 'warn', speech: `${ngn(x.amount)} went to ${x.narration} twice in a few minutes. You may have been charged two times.` });
  });
  return flags;
}

export type Bill = { name: string; amount: number; every: 'month'; next: string; seen: number };

/** Bills that come back: the same place, a similar amount (±15%), roughly a month apart, at least twice. */
export function findBills(txns: Txn[], now = new Date()): Bill[] {
  const groups = new Map<string, Txn[]>();
  for (const x of txns) {
    if (x.type !== 'debit') continue;
    const k = counterparty(x.narration);
    if (!k) continue;
    groups.set(k, [...(groups.get(k) ?? []), x]);
  }
  const bills: Bill[] = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const s = [...list].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const gaps = s.slice(1).map((x, i) => (Date.parse(x.at) - Date.parse(s[i].at)) / DAY);
    const monthly = gaps.filter((g) => g >= 25 && g <= 35);
    const amt = median(s.map((x) => x.amount));
    const steady = s.every((x) => Math.abs(x.amount - amt) <= amt * 0.15);
    if (!monthly.length || !steady || monthly.length < gaps.length / 2) continue;
    const last = Date.parse(s[s.length - 1].at);
    let next = last + 30 * DAY;
    while (next < now.getTime() - DAY) next += 30 * DAY;
    bills.push({ name: s[s.length - 1].narration, amount: Math.round(amt), every: 'month', next: new Date(next).toISOString(), seen: s.length });
  }
  return bills.sort((a, b) => Date.parse(a.next) - Date.parse(b.next));
}

export type Goal = { id: string; name: string; target: number; saved: number; by: string | null; createdAt: string };

/** How much to put aside each week to reach a goal on time, and whether you are on track. */
export function goalPlan(g: Goal, now = new Date()) {
  const left = Math.max(0, g.target - g.saved);
  const pct = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
  if (!g.by) return { left, pct, weekly: null as number | null, weeksLeft: null as number | null, onTrack: true, done: left === 0 };
  const weeksLeft = Math.max(0, Math.ceil((Date.parse(g.by) - now.getTime()) / (7 * DAY)));
  const weekly = weeksLeft > 0 ? Math.ceil(left / weeksLeft / 100) * 100 : left;
  const totalWeeks = Math.max(1, Math.ceil((Date.parse(g.by) - Date.parse(g.createdAt)) / (7 * DAY)));
  const shouldHave = g.target * Math.min(1, (totalWeeks - weeksLeft) / totalWeeks);
  return { left, pct, weekly, weeksLeft, onTrack: g.saved >= shouldHave * 0.9, done: left === 0 };
}

type LockCore = { on: boolean; above: number; trusted: { name: string; phone: string } | null };
/**
 * The safety lock. Tightening it works at once; loosening it (off, a higher limit, another trusted
 * person) is held in `pending` for a day and the trusted person is told, so a thief can't switch it off.
 */
export type Lock = LockCore & { pending?: LockCore | null; pendingAt?: string | null };
export const defaultLock: Lock = { on: false, above: 30_000, trusted: null, pending: null, pendingAt: null };
export const LOCK_WAIT_MS = 24 * 3_600_000;

/** The lock as it stands now, with any waiting change applied once its day is up. */
export function effectiveLock(lock: Lock | null, now = Date.now()): Lock {
  const l = lock ?? defaultLock;
  if (l.pending && l.pendingAt && Date.parse(l.pendingAt) <= now) return { ...l.pending, pending: null, pendingAt: null };
  return l;
}

export const lockIsOn = (lock: Lock | null, now = Date.now()) => {
  const l = effectiveLock(lock, now);
  return l.on && !!l.trusted;
};

/** Whether a send needs a second yes from the trusted person. */
export function needsSecondYes(lock: Lock | null, amount: number, now = Date.now()): boolean {
  return lockIsOn(lock, now) && amount > effectiveLock(lock, now).above;
}

/** Decides what a requested change does: apply now, or wait a day. */
export function changeLock(cur: Lock, want: LockCore, now = Date.now()): { lock: Lock; waits: boolean } {
  const c = effectiveLock(cur, now);
  const looser = lockIsOn(c, now) && (!want.on || !want.trusted || want.above > c.above || want.trusted.phone !== c.trusted?.phone);
  if (looser) return { lock: { ...c, pending: want, pendingAt: new Date(now + LOCK_WAIT_MS).toISOString() }, waits: true };
  return { lock: { ...want, pending: null, pendingAt: null }, waits: false };
}

/** Keeps the newest transactions, without repeats, within the last 120 days. */
export function mergeTxns(old: Txn[], add: Txn[], now = new Date()): Txn[] {
  const seen = new Map<string, Txn>();
  for (const x of [...old, ...add]) seen.set(x.id, x);
  const since = now.getTime() - 120 * DAY;
  return [...seen.values()].filter((x) => Date.parse(x.at) >= since).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 1500);
}
