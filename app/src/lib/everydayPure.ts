// Every day with Kin, with no phone parts so it can be tested anywhere: days together (which
// never reset when you miss a day), little wins, the daily surprise and the moon star shop.

/** The local calendar day, like "2026-11-28". */
export function dayKey(d: Date | number = Date.now()): string {
  const x = new Date(d);
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${x.getFullYear()}-${m}-${day}`;
}

/** Adds today to the days you and Kin spent together. Missing a day never takes any away. */
export function addDay(days: string[], today = dayKey()): { days: string[]; isNew: boolean } {
  if (days.includes(today)) return { days, isNew: false };
  const next = [...days, today].sort();
  // Keep the list small: only the count matters past a year, so fold older days into a number.
  return { days: next.slice(-400), isNew: true };
}

export const togetherCount = (days: string[], folded = 0) => days.length + folded;

export function partOfDay(hour: number): 'morning' | 'afternoon' | 'evening' | 'night' {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

export function hello(name: string, hour = new Date().getHours()) {
  const part = partOfDay(hour);
  const who = name ? `, ${name}` : '';
  return part === 'night' ? `Hello${who}` : `Good ${part}${who}`;
}

// ---- Counters and little wins

export type Counter = 'letters' | 'notes' | 'games' | 'sends' | 'walks' | 'jobs' | 'riddles';
export type Counts = Partial<Record<Counter, number>>;

/** A win at these counts: 1, 5, 10, 25, 50, 100, then every 100. */
export function isMilestone(n: number) {
  return n === 1 || n === 5 || n === 10 || n === 25 || n === 50 || (n >= 100 && n % 100 === 0);
}

const WIN_TEXT: Record<Counter, (n: number) => string> = {
  letters: (n) => (n === 1 ? 'You read your first letter with me!' : `You've read ${n} letters with me!`),
  notes: (n) => (n === 1 ? 'Your first money note check!' : `${n} money notes checked. No one can fool you now.`),
  games: (n) => (n === 1 ? 'Our first game together!' : `${n} games played together!`),
  sends: (n) => (n === 1 ? 'Your first safe money send!' : `${n} safe money sends.`),
  walks: (n) => (n === 1 ? 'Our first walk together!' : `${n} walks together.`),
  jobs: (n) => (n === 1 ? 'Your first job application is out!' : `${n} job applications sent. Keep going!`),
  riddles: (n) => (n === 1 ? 'You solved your first riddle!' : `${n} riddles solved!`),
};

/** Moon stars for a win: bigger milestones give more. */
export const winStars = (n: number) => (n >= 100 ? 20 : n >= 25 ? 10 : n >= 5 ? 5 : 2);

export function bump(counts: Counts, what: Counter, by = 1): { counts: Counts; win: { text: string; stars: number } | null } {
  const n = (counts[what] ?? 0) + by;
  const next = { ...counts, [what]: n };
  return { counts: next, win: isMilestone(n) ? { text: WIN_TEXT[what](n), stars: winStars(n) } : null };
}

// ---- Kin's diary: one short line a day, newest first, kept to 60 days

export type DiaryEntry = { day: string; lines: string[] };

export function writeDiary(diary: DiaryEntry[], line: string, today = dayKey()): DiaryEntry[] {
  const clean = line.trim();
  if (!clean) return diary;
  const first = diary[0];
  if (first?.day === today) {
    if (first.lines.includes(clean)) return diary;
    return [{ day: today, lines: [...first.lines, clean].slice(-8) }, ...diary.slice(1)];
  }
  return [{ day: today, lines: [clean] }, ...diary].slice(0, 60);
}

export function diaryWhen(day: string, today = dayKey()): string {
  if (day === today) return 'Today';
  const d = new Date(`${day}T12:00:00`);
  const t = new Date(`${today}T12:00:00`);
  const diff = Math.round((t.getTime() - d.getTime()) / 86400_000);
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
  return `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}`;
}

// ---- The daily surprise: the same pick all day, a different one tomorrow

/** A small, stable hash so a day always gives the same pick. */
export function hashOf(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const pickForDay = <T,>(list: readonly T[], day = dayKey(), salt = '') => list[hashOf(day + salt) % list.length];

// ---- The moon star shop

export type ShopItem = { id: string; title: string; sub: string; price: number; kind: 'stories' | 'voice' | 'sounds' | 'riddles' };

export const SHOP: ShopItem[] = [
  { id: 'stories-1', title: 'New story pack', sub: 'Five more folk tales', price: 40, kind: 'stories' },
  { id: 'party-voice', title: 'Kin’s party voice', sub: 'Kin sounds extra happy', price: 25, kind: 'voice' },
  { id: 'rain', title: 'Rain sounds for sleep', sub: 'Soft rain at bedtime', price: 15, kind: 'sounds' },
  { id: 'riddles-2', title: 'Riddle pack two', sub: 'Twenty harder riddles', price: 30, kind: 'riddles' },
];

export function buy(stars: number, owned: string[], item: ShopItem): { ok: true; stars: number; owned: string[] } | { ok: false; reason: 'owned' | 'short'; need?: number } {
  if (owned.includes(item.id)) return { ok: false, reason: 'owned' };
  if (stars < item.price) return { ok: false, reason: 'short', need: item.price - stars };
  return { ok: true, stars: stars - item.price, owned: [...owned, item.id] };
}
