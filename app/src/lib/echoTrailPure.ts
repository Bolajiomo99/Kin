// Echo Trail: a game made for ears. Kin plays a sound on your left, right or straight ahead;
// you swipe (or tap) toward it before it fades. Every 5 right answers it speeds up.
// No phone parts here: the rules, the scoring, and the sound itself (a small stereo WAV).

export type Dir = 'left' | 'ahead' | 'right';
export const DIRS: Dir[] = ['left', 'ahead', 'right'];

export type Echo = {
  level: number;
  score: number;
  streak: number;
  best: number;
  lives: number;
  hits: number;
  /** The sound waiting for an answer, and when it played. */
  want: Dir | null;
  playedAt: number;
  over: boolean;
};

export const newGame = (best = 0): Echo => ({ level: 1, score: 0, streak: 0, best, lives: 3, hits: 0, want: null, playedAt: 0, over: false });

/** How long you have to answer at a level: 3 s at first, never under 1.1 s. */
export const windowMs = (level: number) => Math.max(1100, 3000 - (level - 1) * 280);

/** The pitch rises a little with each level, so you hear it getting harder. */
export const pitchOf = (level: number, dir: Dir) => 440 * Math.pow(2, (level - 1) / 12) * (dir === 'ahead' ? 1.25 : 1);

/** Next sound: random, but never the same side three times running. */
export function nextDir(history: Dir[], rnd: () => number = Math.random): Dir {
  const [a, b] = history.slice(-2);
  const pool = a && a === b ? DIRS.filter((d) => d !== a) : DIRS;
  return pool[Math.floor(rnd() * pool.length) % pool.length];
}

export const play = (g: Echo, dir: Dir, now: number): Echo => ({ ...g, want: dir, playedAt: now });

export type Result = 'hit' | 'miss' | 'late' | 'none';

/** An answer. A hit scores 10 × level plus a streak bonus; a miss or a late answer costs a life. */
export function answer(g: Echo, dir: Dir | null, now: number): { game: Echo; result: Result; levelUp: boolean } {
  if (g.over || !g.want) return { game: g, result: 'none', levelUp: false };
  const late = now - g.playedAt > windowMs(g.level);
  if (!late && dir === g.want) {
    const hits = g.hits + 1;
    const streak = g.streak + 1;
    const levelUp = hits % 5 === 0;
    const score = g.score + 10 * g.level + Math.min(20, (streak - 1) * 2);
    return { game: { ...g, hits, streak, score, best: Math.max(g.best, score), level: levelUp ? g.level + 1 : g.level, want: null }, result: 'hit', levelUp };
  }
  const lives = g.lives - 1;
  return { game: { ...g, lives, streak: 0, want: null, over: lives <= 0 }, result: late ? 'late' : 'miss', levelUp: false };
}

/** Moon stars for a finished game: 1 per 50 points, up to 10. */
export const starsFor = (score: number) => Math.min(10, Math.floor(score / 50));

/** Which way a swipe went, from its movement in pixels. Up counts as ahead. */
export function swipeDir(dx: number, dy: number, min = 40): Dir | null {
  if (Math.abs(dx) < min && Math.abs(dy) < min) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'ahead' : null;
}

/**
 * A short tone panned left, right or centre, as a 16-bit stereo WAV file.
 * Soft start and end so it never clicks.
 */
export function toneWav(dir: Dir, freq: number, ms = 450, rate = 22050): Uint8Array {
  const n = Math.floor((rate * ms) / 1000);
  const [l, r] = dir === 'left' ? [1, 0.08] : dir === 'right' ? [0.08, 1] : [0.75, 0.75];
  const data = 44 + n * 4;
  const buf = new ArrayBuffer(data);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, data - 8, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 4, true);
  const fade = Math.floor(rate * 0.03);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / fade, (n - i) / fade);
    // A little second harmonic makes it warmer and easier to place.
    const s = (Math.sin((2 * Math.PI * freq * i) / rate) * 0.8 + Math.sin((4 * Math.PI * freq * i) / rate) * 0.2) * env * 0.6;
    v.setInt16(44 + i * 4, Math.round(s * l * 32767), true);
    v.setInt16(46 + i * 4, Math.round(s * r * 32767), true);
  }
  return new Uint8Array(buf);
}

export const dirWords: Record<Dir, string> = { left: 'left', ahead: 'straight ahead', right: 'right' };
