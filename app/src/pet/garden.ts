// The Moon Garden: moon stars, the daily gift, little quests, stickers, the decor shop and Kin's diary.
// Pure functions only (no React, no storage), so the rules are easy to test and to trust.
// Golden rule, same as the pet: nothing here ever punishes you for being away. No streaks to lose.

export type GardenEvent = 'feed' | 'pat' | 'play' | 'flight' | 'catch' | 'match' | 'nap' | 'talk' | 'task' | 'decorate' | 'photo' | 'gift' | 'quest';
export type Game = 'flight' | 'catch' | 'match';
export type Counts = Partial<Record<GardenEvent, number>>;

const DAY = 86_400_000;

/** Local calendar day as YYYY-MM-DD. Quests, the gift and the diary all turn over at local midnight. */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Days you and Kin have known each other, counting the first day as day 1. It only ever goes up. */
export function daysTogether(bornAt: number, now: number): number {
  const start = new Date(bornAt);
  start.setHours(0, 0, 0, 0);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.max(1, Math.round((today.getTime() - start.getTime()) / DAY) + 1);
}

/** Small stable hash, so the same day always gets the same quests. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------- Daily gift ----------

export type Gift = { stars: number; treat?: 'moonCake' | 'starTea' | 'honey'; sticker?: string };

/**
 * The gift for your Nth day together. It grows gently over a week, then the week starts again.
 * Missing days never resets anything: the cycle follows days together, not days in a row.
 */
export function giftFor(day: number): Gift {
  const step = ((day - 1) % 7) + 1;
  const stars = [10, 12, 15, 18, 20, 25, 40][step - 1];
  if (step === 3) return { stars, treat: 'honey' };
  if (step === 5) return { stars, treat: 'starTea' };
  if (step === 7) return { stars, treat: 'moonCake', sticker: day >= 7 && day < 14 ? 'firstWeek' : undefined };
  return { stars };
}

export function canClaimGift(lastGiftDay: string | null, now: number): boolean {
  return lastGiftDay !== dayKey(now);
}

// ---------- Quests ----------

export type QuestDef = { id: string; event: GardenEvent; target: number; stars: number; title: string };

/** Everything Kin might ask for. Kind, quick things that fit in a busy day. */
export const QUESTS: QuestDef[] = [
  { id: 'feed2', event: 'feed', target: 2, stars: 10, title: 'Give Kin 2 snacks' },
  { id: 'pat5', event: 'pat', target: 5, stars: 8, title: 'Pat Kin 5 times' },
  { id: 'flight1', event: 'flight', target: 1, stars: 15, title: 'Play Moon Flight once' },
  { id: 'catch1', event: 'catch', target: 1, stars: 12, title: 'Catch the moons once' },
  { id: 'match1', event: 'match', target: 1, stars: 12, title: 'Play Star match once' },
  { id: 'talk3', event: 'talk', target: 3, stars: 10, title: 'Tell Kin 3 things' },
  { id: 'task1', event: 'task', target: 1, stars: 15, title: 'Let Kin help with 1 task' },
  { id: 'nap1', event: 'nap', target: 1, stars: 8, title: 'Tuck Kin in for a nap' },
  { id: 'decorate1', event: 'decorate', target: 1, stars: 10, title: 'Move something in the Den' },
  { id: 'photo1', event: 'photo', target: 1, stars: 10, title: 'Take a photo of Kin' },
];

/** Three quests for the day, always one game, picked the same way for the whole day. */
export function questsFor(day: string): QuestDef[] {
  const h = hash(day);
  const games = QUESTS.filter((q) => q.event === 'flight' || q.event === 'catch' || q.event === 'match');
  const rest = QUESTS.filter((q) => !games.includes(q));
  const game = games[h % games.length];
  const a = rest[(h >>> 4) % rest.length];
  let b = rest[(h >>> 9) % rest.length];
  if (b.id === a.id) b = rest[(rest.indexOf(a) + 1) % rest.length];
  return [a, game, b];
}

export type QuestState = { day: string; progress: Record<string, number>; claimed: string[] };

export const freshQuests = (day: string): QuestState => ({ day, progress: {}, claimed: [] });

/** Count an event towards today's quests. A new day starts fresh quests. */
export function questProgress(q: QuestState, event: GardenEvent, now: number, n = 1): QuestState {
  const day = dayKey(now);
  const base = q.day === day ? q : freshQuests(day);
  const progress = { ...base.progress };
  for (const def of questsFor(day)) if (def.event === event) progress[def.id] = Math.min(def.target, (progress[def.id] ?? 0) + n);
  return { ...base, progress };
}

/** Claim a finished quest. Returns the stars earned (0 if not ready or already claimed). */
export function claimQuest(q: QuestState, id: string, now: number): { state: QuestState; stars: number } {
  const day = dayKey(now);
  const def = questsFor(day).find((d) => d.id === id);
  if (!def || q.day !== day || q.claimed.includes(id) || (q.progress[id] ?? 0) < def.target) return { state: q, stars: 0 };
  return { state: { ...q, claimed: [...q.claimed, id] }, stars: def.stars };
}

/** Bonus for finishing all three quests in a day. */
export const ALL_QUESTS_BONUS = 20;

// ---------- Games ----------

/** Moon stars for a game. Every game gives a little, so playing is never wasted. */
export function starsForGame(game: Game, points: number): number {
  const per = { flight: 3, catch: 5, match: 1 }[game];
  return Math.max(2, Math.min(60, Math.floor(points / per)));
}

/** Joy-score (0..1) that the pet engine uses after a game. */
export function gameScore(game: Game, points: number): number {
  const good = { flight: 30, catch: 40, match: 20 }[game];
  return Math.min(1, points / good);
}

// ---------- Shop and decor ----------

export type DecorId = 'fairyLights' | 'hammock' | 'flowerPot' | 'swing' | 'moonLamp' | 'telescope' | 'mushroomSeat' | 'starScarf';
export type DecorDef = { id: DecorId; name: string; price: number; level: number; note: string; wear?: boolean };

export const DECOR: DecorDef[] = [
  { id: 'flowerPot', name: 'Flower pot', price: 60, level: 1, note: 'Moon flowers that glow at night' },
  { id: 'fairyLights', name: 'Fairy lights', price: 120, level: 2, note: 'Warm little lights for the trees' },
  { id: 'mushroomSeat', name: 'Mushroom seat', price: 150, level: 3, note: 'A soft seat for a tired fox' },
  { id: 'moonLamp', name: 'Moon lamp', price: 200, level: 4, note: 'Glows softly when Kin naps' },
  { id: 'starScarf', name: 'Star scarf', price: 220, level: 5, note: 'Kin wears it. Very cosy', wear: true },
  { id: 'hammock', name: 'Hammock', price: 300, level: 6, note: 'Kin naps here on lazy days' },
  { id: 'swing', name: 'Swing', price: 350, level: 8, note: 'Wheee!' },
  { id: 'telescope', name: 'Telescope', price: 450, level: 10, note: 'For counting stars with Kin' },
];

export type BuyResult = { ok: true; stars: number } | { ok: false; reason: 'owned' | 'level' | 'stars' | 'unknown' };

export function canBuy(id: DecorId, stars: number, level: number, owned: readonly string[]): BuyResult {
  const d = DECOR.find((x) => x.id === id);
  if (!d) return { ok: false, reason: 'unknown' };
  if (owned.includes(id)) return { ok: false, reason: 'owned' };
  if (level < d.level) return { ok: false, reason: 'level' };
  if (stars < d.price) return { ok: false, reason: 'stars' };
  return { ok: true, stars: stars - d.price };
}

/** Where a thing sits in the Den, as 0..1 of the garden's width and height. */
export type Placed = { id: DecorId; x: number; y: number; flip?: boolean };

export const DEFAULT_SPOT: Record<DecorId, { x: number; y: number }> = {
  flowerPot: { x: 0.2, y: 0.78 },
  fairyLights: { x: 0.5, y: 0.42 },
  mushroomSeat: { x: 0.78, y: 0.8 },
  moonLamp: { x: 0.12, y: 0.66 },
  starScarf: { x: 0.5, y: 0.6 },
  hammock: { x: 0.74, y: 0.62 },
  swing: { x: 0.3, y: 0.55 },
  telescope: { x: 0.86, y: 0.7 },
};

/** Keep things inside the garden's ground, away from the top bar. */
export function clampSpot(x: number, y: number): { x: number; y: number } {
  return { x: Math.min(0.92, Math.max(0.08, x)), y: Math.min(0.9, Math.max(0.4, y)) };
}

// ---------- Stickers ----------

export type Stats = { totals: Counts; best: Partial<Record<Game, number>>; level: number; days: number; owned: number; photos: number };
export type StickerDef = { id: string; name: string; hint: string; icon: string; earned: (s: Stats) => boolean };

const t = (s: Stats, e: GardenEvent) => s.totals[e] ?? 0;

export const STICKERS: StickerDef[] = [
  { id: 'hello', name: 'Hello, friend', hint: 'Meet Kin', icon: 'heart', earned: () => true },
  { id: 'firstSnack', name: 'First snack', hint: 'Feed Kin once', icon: 'bowl', earned: (s) => t(s, 'feed') >= 1 },
  { id: 'chef', name: 'Little chef', hint: 'Feed Kin 25 times', icon: 'bowl', earned: (s) => t(s, 'feed') >= 25 },
  { id: 'cuddles', name: 'Cuddle buddy', hint: 'Pat Kin 50 times', icon: 'heart', earned: (s) => t(s, 'pat') >= 50 },
  { id: 'flyer', name: 'Moon flyer', hint: 'Score 10 in Moon Flight', icon: 'moon', earned: (s) => (s.best.flight ?? 0) >= 10 },
  { id: 'skyHigh', name: 'Sky high', hint: 'Score 30 in Moon Flight', icon: 'star', earned: (s) => (s.best.flight ?? 0) >= 30 },
  { id: 'catcher', name: 'Moon catcher', hint: 'Catch 30 moons in one game', icon: 'moon', earned: (s) => (s.best.catch ?? 0) >= 30 },
  { id: 'memory', name: 'Sharp memory', hint: 'Win Star match', icon: 'sparkles', earned: (s) => t(s, 'match') >= 1 },
  { id: 'helper', name: 'Helping paw', hint: 'Let Kin help with 10 tasks', icon: 'tasks', earned: (s) => t(s, 'task') >= 10 },
  { id: 'chatty', name: 'Chatterbox', hint: 'Tell Kin 50 things', icon: 'chat', earned: (s) => t(s, 'talk') >= 50 },
  { id: 'sleepy', name: 'Sweet dreams', hint: 'Tuck Kin in 5 times', icon: 'moon', earned: (s) => t(s, 'nap') >= 5 },
  { id: 'decorator', name: 'Den designer', hint: 'Own 3 things for the Den', icon: 'sparkles', earned: (s) => s.owned >= 3 },
  { id: 'photographer', name: 'Say cheese', hint: 'Take 5 photos of Kin', icon: 'camera', earned: (s) => s.photos >= 5 },
  { id: 'quester', name: 'Quest friend', hint: 'Finish 10 quests', icon: 'check', earned: (s) => t(s, 'quest') >= 10 },
  { id: 'firstWeek', name: 'One week together', hint: '7 days with Kin', icon: 'calendar', earned: (s) => s.days >= 7 },
  { id: 'month', name: 'Moon month', hint: '30 days with Kin', icon: 'moon', earned: (s) => s.days >= 30 },
  { id: 'young', name: 'Growing up', hint: 'Reach level 5', icon: 'star', earned: (s) => s.level >= 5 },
  { id: 'grown', name: 'All grown up', hint: 'Reach level 12', icon: 'star', earned: (s) => s.level >= 12 },
];

/** Stickers earned by these stats that are not in the book yet. */
export function newStickers(stats: Stats, have: readonly string[]): string[] {
  return STICKERS.filter((s) => !have.includes(s.id) && s.earned(stats)).map((s) => s.id);
}

// ---------- Diary ----------

/** What happened on one day, in Kin's own words. Short, warm, never guilt. */
export function diaryLines(c: Counts, user: string): string[] {
  const out: string[] = [];
  const n = (e: GardenEvent) => c[e] ?? 0;
  if (n('feed')) out.push(n('feed') > 2 ? `${user} spoiled me with ${n('feed')} snacks. My tummy is so happy.` : `${user} gave me a snack. Yum!`);
  if (n('flight')) out.push(`We flew over the moon clouds ${n('flight') > 1 ? `${n('flight')} times` : 'together'}.`);
  if (n('catch') || n('match')) out.push('We played games and I did my best.');
  if (n('task')) out.push(`I helped with ${n('task') > 1 ? `${n('task')} things` : 'something important'}. I feel useful!`);
  if (n('talk')) out.push(n('talk') > 5 ? 'We talked a lot today. I love our chats.' : 'We had a little chat.');
  if (n('pat')) out.push(n('pat') > 5 ? 'So many pats. I am glowing.' : 'I got a pat on the head.');
  if (n('decorate')) out.push('We made the Den even cosier.');
  if (n('photo')) out.push('I posed for a photo. Did I look cute?');
  if (n('nap')) out.push('I had a lovely nap.');
  if (!out.length) out.push('A quiet day. I watched the moon and thought of you.');
  return out;
}

/** Time of day for the garden sky. */
export type Sky = 'dawn' | 'day' | 'dusk' | 'night';
export function skyAt(hour: number): Sky {
  if (hour >= 5 && hour < 7) return 'dawn';
  if (hour >= 7 && hour < 17) return 'day';
  if (hour >= 17 && hour < 19) return 'dusk';
  return 'night';
}
