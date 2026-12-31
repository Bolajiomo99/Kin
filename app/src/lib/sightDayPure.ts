// Times, medicine and sales said out loud, with no phone parts so they can be tested anywhere.

const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45, fifty: 50, half: 0.5 };
const NUM_RE = '\\d+(?:\\.\\d+)?|forty five|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|half an?';
export const num = (w: string): number => {
  const t = w.toLowerCase().trim();
  if (/^half/.test(t)) return 0.5;
  return t in NUM ? NUM[t] : Number(t);
};

const pad = (n: number) => String(n).padStart(2, '0');

/** "8 in the morning and 9 at night", "8am, 2 pm", "14:30", "noon" → ["08:00", "21:00"]. */
export function spokenTimes(said: string): string[] {
  const t = said.toLowerCase().replace(/\./g, '');
  const out: string[] = [];
  const add = (h: number, m: number) => {
    if (h >= 0 && h < 24 && m >= 0 && m < 60) out.push(`${pad(h)}:${pad(m)}`);
  };
  const re = /\b(noon|midday|midnight)\b|\b(half past |quarter past |quarter to )?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:[: ](\d{2}))?\s*(?:o'?clock\s*)?(am|pm|a m|p m)?\b(?:\s*(?:in the |at |every )?(morning|afternoon|evening|night|midnight)\b)?/g;
  for (const m of t.matchAll(re)) {
    if (m[1]) {
      add(m[1] === 'midnight' ? 0 : 12, 0);
      continue;
    }
    // "2 tablets" is not a time: a bare number needs a clue that it is one.
    const before = t.slice(Math.max(0, m.index - 12), m.index);
    const clue = m[2] || m[4] || m[5] || m[6] || /o'?clock/.test(m[0]) || /\b(at|by|and|every)\s$/.test(before);
    if (!clue) continue;
    let h = num(m[3]);
    let min = m[4] ? Number(m[4]) : 0;
    if (h > 23) continue;
    const ap = m[5]?.replace(/\s/g, '');
    const part = m[6];
    if (ap === 'pm' || part === 'afternoon' || part === 'evening' || (part === 'night' && h >= 6 && h < 12)) h = h < 12 ? h + 12 : h;
    else if ((ap === 'am' || part === 'morning' || part === 'night' || part === 'midnight') && h === 12) h = 0;
    if (m[2]?.startsWith('half')) min = 30;
    if (m[2]?.startsWith('quarter past')) min = 15;
    if (m[2]?.startsWith('quarter to')) (h = (h + 23) % 24), (min = 45);
    add(h, min);
  }
  if (!out.length) {
    if (/\bmorning\b/.test(t)) add(8, 0);
    if (/\bafternoon\b/.test(t)) add(14, 0);
    if (/\b(evening|night|bedtime)\b/.test(t)) add(20, 0);
  }
  if (!out.length) {
    if (/\b(once)\b/.test(t)) add(8, 0);
    else if (/\b(twice|two times)\b/.test(t)) (add(8, 0), add(20, 0));
    else if (/\b(three times|thrice)\b/.test(t)) (add(8, 0), add(14, 0), add(20, 0));
  }
  return [...new Set(out)].sort();
}

/** "08:00" → "8 in the morning". */
export function sayTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  if (h === 0 && !m) return 'midnight';
  if (h === 12 && !m) return 'noon';
  const h12 = h % 12 || 12;
  return `${h12}${m ? ` ${pad(m)}` : ''} ${h < 12 ? 'in the morning' : h < 17 ? 'in the afternoon' : h < 20 ? 'in the evening' : 'at night'}`;
}

/** When a spoken reminder is due, and what is left of the sentence. */
export function spokenReminder(said: string, now = new Date()): { title: string; due: number | null } {
  let title = said;
  const rel = new RegExp(`\\bin\\s+(${NUM_RE})\\s+(minute|min|hour|day|week)s?\\b`, 'i').exec(said);
  if (rel) {
    const unit = { minute: 60_000, min: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000 }[rel[2].toLowerCase() as 'minute'];
    title = said.replace(rel[0], '');
    return { title: tidyTitle(title), due: now.getTime() + num(rel[1]) * unit };
  }
  const tomorrow = /\btomorrow\b/i.test(said);
  const times = spokenTimes(said);
  if (!times.length && !tomorrow) return { title: tidyTitle(said), due: null };
  const [h, m] = (times[0] ?? '09:00').split(':').map(Number);
  const d = new Date(now);
  if (tomorrow) d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0);
  // "At 7" said at 3 in the afternoon means this evening, not tomorrow morning.
  const vague = !/\b(am|pm|morning|afternoon|evening|night|noon|midnight)\b/i.test(said);
  if (!tomorrow && d.getTime() <= now.getTime() && vague && h < 12 && h + 12 > now.getHours()) d.setHours(h + 12);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  title = said
    .replace(/\btomorrow\b/gi, '')
    .replace(/\b(at|by)\s+(half past |quarter past |quarter to )?(\d{1,2}([: ]\d{2})?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight)\s*(o'?clock)?\s*(am|pm)?\b/gi, '')
    .replace(/\b(in the (morning|afternoon|evening)|at night|tonight|this (morning|afternoon|evening))\b/gi, '');
  return { title: tidyTitle(title), due: d.getTime() };
}
const tidyTitle = (s: string) => s.replace(/\s+/g, ' ').replace(/^(to|that|about)\s+/i, '').replace(/[\s,.]+$/, '').trim() || 'Reminder';

// ---- Medicine

export type Pill = { id: string; name: string; times: string[]; notifIds: string[] };
/** One dose taken: which medicine, the time it was due, and when it was marked. */
export type Dose = { pill: string; day: string; time: string; at: number };

/** "Paracetamol at 8 in the morning and 8 at night" → name and times. */
export function spokenPill(said: string): { name: string; times: string[] } {
  const times = spokenTimes(said);
  const name = said
    .replace(/^(please |kin |hey kin )*(remind me to take|remind me about|remind me|add|take|i take|my medicine is)\s+(my\s+)?/i, '')
    .replace(/\s*\b(at|by|every|once|twice|thrice|three times|two times|in the|morning|noon|night|\d{1,2}([:.]\d{2})?\s*(am|pm|a\.m|p\.m)).*$/i, '')
    .replace(/[,.]+$/, '')
    .trim();
  return { name: name ? name[0].toUpperCase() + name.slice(1) : '', times };
}

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/** Today's doses in order, and whether each was taken, missed (over an hour late) or is still to come. */
export function dosesToday(pills: Pill[], log: Dose[], day: string, nowMins: number) {
  return pills
    .flatMap((p) => p.times.map((time) => ({ pill: p, time, taken: log.find((d) => d.pill === p.id && d.day === day && d.time === time) ?? null })))
    .map((d) => ({ ...d, state: d.taken ? ('taken' as const) : mins(d.time) + 60 < nowMins ? ('missed' as const) : mins(d.time) <= nowMins + 30 ? ('due' as const) : ('later' as const) }))
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** "Did I take it?" in one breath. A dose is never guessed: only what was marked counts as taken. */
export function pillSpeech(list: ReturnType<typeof dosesToday>, clock: (at: number) => string): string {
  if (!list.length) return 'You have no medicine saved yet. Tell me the name and the times, like: Paracetamol at 8 in the morning and 8 at night.';
  const taken = list.filter((d) => d.taken);
  const due = list.filter((d) => d.state === 'due');
  const missed = list.filter((d) => d.state === 'missed');
  const later = list.find((d) => d.state === 'later');
  const parts = [
    ...taken.map((d) => `You took ${d.pill.name} at ${clock(d.taken!.at)}.`),
    ...due.map((d) => `It is time for ${d.pill.name}. You have not marked it yet.`),
    ...missed.map((d) => `You have not marked ${d.pill.name} from ${sayTime(d.time)}. If you are not sure you took it, do not take a double dose. Ask a pharmacist.`),
  ];
  if (later) parts.push(`Next is ${later.pill.name} at ${sayTime(later.time)}.`);
  else if (!due.length && !missed.length) parts.push('That is all for today.');
  return parts.join(' ');
}

/** The dose "I took it" means: the one due now, else the latest missed one, else the next one within two hours. */
export function doseToMark(list: ReturnType<typeof dosesToday>, nowMins: number, name = '') {
  const pool = name ? list.filter((d) => d.pill.name.toLowerCase().includes(name.toLowerCase())) : list;
  return pool.find((d) => d.state === 'due') ?? [...pool].reverse().find((d) => d.state === 'missed') ?? pool.find((d) => d.state === 'later' && mins(d.time) - nowMins <= 120) ?? null;
}

// ---- A small shop: what was sold, for how much, and what is left

export type Sale = { id: string; at: number; item: string; qty: number; total: number };
export type Stock = Record<string, number>;

const itemKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/^(of|the|some|my)\s+/, '')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim()
    .replace(/(?<=\p{L}{3})s$/u, '');

/** "I sold two bags of rice for 5,000" or "sold 3 sachets of milk at 200 each". Null when no amount was said. */
export function spokenSale(said: string, amountOf: (s: string) => number): { item: string; qty: number; total: number } | null {
  const m = /\bsold\s+(.+?)\s+(for|at)\s+(.+)$/i.exec(said.trim());
  if (!m) return null;
  const each = /\b(each|per|one one)\b/i.test(m[3]);
  const price = amountOf(m[3].replace(/\b(each|per .*|one one)\b.*$/i, ''));
  if (!price) return null;
  const q = new RegExp(`^(${NUM_RE})\\s+(.+)$`, 'i').exec(m[1]);
  const qty = q ? num(q[1]) || 1 : 1;
  return { item: itemKey(q ? q[2] : m[1]), qty, total: Math.round(each ? price * qty : price) };
}

/** "I have 20 bags of rice" or "add 5 bags of rice to my stock". */
export function spokenStock(said: string): { item: string; qty: number; add: boolean } | null {
  const m = new RegExp(`\\b(i have|we have|i bought|add|restock(?:ed)?)\\s+(${NUM_RE})\\s+(.+?)(?:\\s+(?:to|in)\\s+(?:my\\s+)?(?:stock|shop|store))?(?:\\s+left)?[.!]*$`, 'i').exec(said.trim());
  if (!m) return null;
  const qty = num(m[2]);
  return Number.isFinite(qty) ? { item: itemKey(m[3]), qty, add: !/have/i.test(m[1]) } : null;
}

export function sellFrom(stock: Stock, item: string, qty: number): { stock: Stock; left: number | null } {
  if (!(item in stock)) return { stock, left: null };
  const left = Math.max(0, stock[item] - qty);
  return { stock: { ...stock, [item]: left }, left };
}

/** The day's total and the best seller, said out loud. */
export function salesSpeech(sales: Sale[], when = 'today'): string {
  if (!sales.length) return `No sales recorded ${when} yet. Say something like: I sold two bags of rice for 5,000.`;
  const total = sales.reduce((a, s) => a + s.total, 0);
  const by = new Map<string, number>();
  for (const s of sales) by.set(s.item, (by.get(s.item) ?? 0) + s.total);
  const [best] = [...by.entries()].sort((a, b) => b[1] - a[1]);
  return `You made ${total.toLocaleString('en-NG')} naira ${when} from ${sales.length} ${sales.length === 1 ? 'sale' : 'sales'}. ${by.size > 1 ? `Most came from ${best[0]}, ${best[1].toLocaleString('en-NG')} naira.` : `All from ${best[0]}.`}`;
}

// ---- Forms by voice

export type FormField = { label: string; ask: string; value?: string };
export type FormDoc = { title: string; about: string; fields: FormField[] };

/** Reads the form's fields from Kin's JSON answer; null when the picture wasn't a form. */
export function parseForm(raw: string): FormDoc | null {
  const m = /\{[\s\S]*\}/.exec(raw);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { title?: unknown; about?: unknown; fields?: { label?: unknown; ask?: unknown; value?: unknown }[] };
    const fields = (Array.isArray(j.fields) ? j.fields : [])
      .filter((f) => typeof f?.label === 'string' && f.label.trim())
      .slice(0, 60)
      .map((f) => ({ label: String(f.label).trim(), ask: typeof f.ask === 'string' && f.ask.trim() ? f.ask.trim() : `${String(f.label).trim()}?`, value: typeof f.value === 'string' && f.value.trim() ? f.value.trim() : undefined }));
    return fields.length ? { title: String(j.title ?? 'Form').slice(0, 120), about: String(j.about ?? '').slice(0, 300), fields } : null;
  } catch {
    return null;
  }
}

export const formText = (f: FormDoc) => `${f.title}\n\n${f.fields.map((x) => `${x.label}: ${x.value || '(left blank)'}`).join('\n')}`;
export const formSpeech = (f: FormDoc) => `${f.title}. ${f.fields.map((x) => `${x.label}: ${x.value || 'left blank'}`).join('. ')}.`;

// ---- Quizzes made from a topic or your own notes

export type QuizItem = { q: string; a: string; why: string };
export function parseQuiz(raw: string): QuizItem[] {
  const m = /\[[\s\S]*\]/.exec(raw);
  if (!m) return [];
  try {
    return (JSON.parse(m[0]) as Partial<QuizItem>[]).filter((x) => typeof x?.q === 'string' && typeof x?.a === 'string').map((x) => ({ q: x.q!, a: x.a!, why: typeof x.why === 'string' ? x.why : '' })).slice(0, 10);
  } catch {
    return [];
  }
}

/** Sums for practising with no internet. */
export function sums(n: number, rand = Math.random): QuizItem[] {
  return Array.from({ length: n }, () => {
    const a = 2 + Math.floor(rand() * 11);
    const b = 2 + Math.floor(rand() * 11);
    return rand() < 0.5 ? { q: `What is ${a} times ${b}?`, a: String(a * b), why: `${a} times ${b} is ${a * b}.` } : { q: `What is ${a * b} divided by ${a}?`, a: String(b), why: `${a} times ${b} is ${a * b}.` };
  });
}

const plainWords = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((w) => (w in NUM && w !== 'a' && w !== 'an' ? String(NUM[w]) : w))
    .filter((w) => w && !['the', 'a', 'an', 'is', 'it', 'of', 'to', 'its', 'i', 'think'].includes(w));

/** Kind marking: right when most of the answer's words were said. */
export function quizRight(said: string, answer: string) {
  const want = plainWords(answer);
  const got = new Set(plainWords(said));
  if (!want.length) return false;
  return want.filter((w) => got.has(w)).length / want.length >= 0.6;
}

/** A short stable name for a line of text (for saved sound files). */
export function hash(s: string) {
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < s.length; i++) {
    a = (a * 33) ^ s.charCodeAt(i);
    b = (b * 31) ^ s.charCodeAt(i);
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

/** The name in "my name is Ada Obi" or just "Ada". */
export const nameIn = (said: string) =>
  said
    .trim()
    .replace(/^(hi|hello|hey)[, ]+(kin[, ]+)?/i, '')
    .replace(/^(yes|no)[, ]+/i, '')
    .replace(/^(my name is|my name's|i am|i'm|it's|it is|call me|they call me|na)\s+/i, '')
    .replace(/[.!?,]+$/, '')
    .split(/\s+/)
    .slice(0, 4)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
    .slice(0, 30);
