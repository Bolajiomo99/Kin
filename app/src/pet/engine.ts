// Kin's little life. Pure functions only, so it is easy to test and to run on the server too.
// Golden rule: Kin never dies, never gets sick and never makes you feel bad for being away.

export type Stage = 'egg' | 'hatchling' | 'young' | 'grown';
export type Mood = 'happy' | 'playful' | 'calm' | 'hungry' | 'sleepy' | 'missedYou' | 'proud';
export type Food = 'berry' | 'moonCake' | 'honey' | 'fish' | 'starTea';

export type PetState = {
  hunger: number; // 0 empty .. 100 full
  energy: number; // 0 tired .. 100 bright
  joy: number; // 0 low .. 100 glowing
  xp: number;
  asleep: boolean;
  bornAt: number;
  lastTick: number;
  lastSeen: number;
  lastFed: number;
};

const HOUR = 3_600_000;
/** Stats never fall below this. Coming back after a week feels like coming back after a night. */
export const FLOOR = 25;
/** We only count this much absence when decaying. */
const MAX_AWAY = 10 * HOUR;

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));

export function newPet(now: number): PetState {
  return { hunger: 80, energy: 90, joy: 80, xp: 0, asleep: false, bornAt: now, lastTick: now, lastSeen: now, lastFed: now };
}

// Levels: each level needs a bit more xp than the last. Level 1 starts at 0.
export function xpForLevel(level: number): number {
  return 25 * (level - 1) * level;
}

export function levelOf(xp: number): number {
  let l = 1;
  while (xpForLevel(l + 1) <= xp) l++;
  return l;
}

export function levelProgress(xp: number): number {
  const l = levelOf(xp);
  const a = xpForLevel(l);
  return (xp - a) / (xpForLevel(l + 1) - a);
}

export function stageOf(xp: number): Stage {
  const l = levelOf(xp);
  if (l < 2) return 'egg';
  if (l < 5) return 'hatchling';
  if (l < 12) return 'young';
  return 'grown';
}

/** Move time forward. Per hour awake: hunger -6, energy -4, joy -3. Asleep, energy comes back. */
export function tick(s: PetState, now: number): PetState {
  const h = Math.min(Math.max(0, now - s.lastTick), MAX_AWAY) / HOUR;
  if (h === 0) return s;
  const decay = (v: number, rate: number) => (v <= FLOOR ? v : Math.max(FLOOR, v - rate * h));
  return {
    ...s,
    hunger: decay(s.hunger, s.asleep ? 2 : 6),
    energy: s.asleep ? clamp(s.energy + 12 * h) : decay(s.energy, 4),
    joy: decay(s.joy, s.asleep ? 1 : 3),
    asleep: s.asleep && s.energy + 12 * h < 100,
    lastTick: now,
  };
}

const foods: Record<Food, { hunger: number; joy: number; energy: number }> = {
  berry: { hunger: 12, joy: 4, energy: 2 },
  honey: { hunger: 15, joy: 8, energy: 6 },
  fish: { hunger: 30, joy: 5, energy: 4 },
  moonCake: { hunger: 22, joy: 12, energy: 3 },
  starTea: { hunger: 6, joy: 6, energy: 15 },
};

export function feed(s: PetState, food: Food, now: number): { state: PetState; full: boolean } {
  if (s.hunger >= 95) return { state: s, full: true };
  const f = foods[food];
  return {
    full: false,
    state: { ...s, hunger: clamp(s.hunger + f.hunger), joy: clamp(s.joy + f.joy), energy: clamp(s.energy + f.energy), xp: s.xp + 2, lastFed: now, lastSeen: now },
  };
}

export function pat(s: PetState, now: number): PetState {
  return { ...s, joy: clamp(s.joy + 6), xp: s.xp + 1, lastSeen: now };
}

/** score 0..1 from a mini game. Playing costs a little energy and gives joy. */
export function play(s: PetState, score: number, now: number): PetState {
  const sc = clamp(score, 0, 1);
  return { ...s, joy: clamp(s.joy + 10 + 10 * sc), energy: clamp(s.energy - 8, FLOOR), xp: s.xp + Math.round(4 + 8 * sc), lastSeen: now };
}

export function sleep(s: PetState): PetState {
  return { ...s, asleep: true };
}

export function wake(s: PetState, now: number): PetState {
  return { ...s, asleep: false, lastSeen: now };
}

/** Helping you (sending an email, finishing a task) is how Kin grows the most. */
export function helped(s: PetState, amount = 5, now = s.lastSeen): PetState {
  return { ...s, xp: s.xp + amount, joy: clamp(s.joy + 3), lastSeen: now };
}

/** Say hello when the app opens. Long absence makes Kin happy to see you, never sad at you. */
export function greet(s: PetState, now: number): { state: PetState; missed: boolean } {
  const missed = now - s.lastSeen > 12 * HOUR;
  const state = { ...tick(s, now), lastSeen: now };
  if (missed) state.joy = clamp(state.joy + 15);
  return { state, missed };
}

export function moodOf(s: PetState, hour: number, ctx: { missed?: boolean; leveledUp?: boolean } = {}): Mood {
  if (ctx.leveledUp) return 'proud';
  if (ctx.missed) return 'missedYou';
  if (s.asleep || s.energy < 35 || hour >= 23 || hour < 6) return 'sleepy';
  if (s.hunger < 40) return 'hungry';
  if (s.joy > 75 && s.energy > 60) return 'playful';
  if (s.joy > 55) return 'happy';
  return 'calm';
}
