// Moon Flight: tap to flap, glide Kin between the cloud towers, grab stars, and a moon bubble saves you once.
// Pure game rules (no React), stepped by the screen every frame, so they can be tested.

export type Pillar = { id: number; x: number; gapY: number; gap: number; passed: boolean };
export type Pickup = { id: number; x: number; y: number; kind: 'star' | 'shield'; taken: boolean };

export type Flight = {
  w: number;
  h: number;
  kinX: number;
  y: number;
  vy: number;
  t: number;
  score: number;
  stars: number;
  combo: number;
  shield: boolean;
  /** Short safe time after the shield pops, so you can fly out of the cloud. */
  safeUntil: number;
  pillars: Pillar[];
  pickups: Pickup[];
  nextId: number;
  seed: number;
  over: boolean;
  started: boolean;
};

export const RULES = {
  gravity: 1500,
  flap: -470,
  maxFall: 720,
  kinR: 20,
  pillarW: 72,
  spacing: 230,
  ground: 70, // grass at the bottom
  firstPillarAfter: 1.2, // seconds of calm flying before the first tower
};

/** Speed grows gently with the score, then stops growing. */
export const speedAt = (score: number) => Math.min(235, 150 + score * 3);
/** The gap narrows gently, never below a fair size. */
export const gapAt = (score: number, h: number) => Math.max(h * 0.22, Math.min(200, h * 0.3) - score * 2.2);

function rand(seed: number): [number, number] {
  const next = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return [next / 4294967296, next];
}

export function newFlight(w: number, h: number, seed = Date.now() >>> 0): Flight {
  return { w, h, kinX: w * 0.28, y: h * 0.42, vy: 0, t: 0, score: 0, stars: 0, combo: 0, shield: false, safeUntil: 0, pillars: [], pickups: [], nextId: 1, seed, over: false, started: false };
}

export function flap(s: Flight): Flight {
  if (s.over) return s;
  return { ...s, vy: RULES.flap, started: true };
}

function spawn(s: Flight): Flight {
  let seed = s.seed;
  let r: number;
  [r, seed] = rand(seed);
  const gap = gapAt(s.score, s.h);
  const top = 60 + gap / 2;
  const bottom = s.h - RULES.ground - 30 - gap / 2;
  const gapY = top + r * Math.max(0, bottom - top);
  const id = s.nextId;
  const pillars = [...s.pillars, { id, x: s.w + RULES.pillarW, gapY, gap, passed: false }];
  const pickups = [...s.pickups];
  [r, seed] = rand(seed);
  // A moon bubble every so often, otherwise usually a star in the gap.
  if (id % 12 === 0 && !s.shield) pickups.push({ id, x: s.w + RULES.pillarW + RULES.spacing / 2, y: gapY, kind: 'shield', taken: false });
  else if (r < 0.65) pickups.push({ id, x: s.w + RULES.pillarW + RULES.spacing / 2, y: gapY + (r - 0.3) * gap * 0.6, kind: 'star', taken: false });
  return { ...s, pillars, pickups, nextId: id + 1, seed };
}

const hits = (s: Flight, p: Pillar) => {
  const r = RULES.kinR;
  const inX = s.kinX + r > p.x && s.kinX - r < p.x + RULES.pillarW;
  const inGap = s.y - r > p.gapY - p.gap / 2 && s.y + r < p.gapY + p.gap / 2;
  return inX && !inGap;
};

/** Move the game forward by dt seconds. */
export function step(s: Flight, dt: number): Flight {
  if (s.over) return s;
  if (!s.started) return { ...s, t: s.t + dt, y: s.h * 0.42 + Math.sin((s.t + dt) * 3) * 8 };
  const d = Math.min(dt, 1 / 20);
  const speed = speedAt(s.score);
  let n: Flight = { ...s, t: s.t + d, vy: Math.min(RULES.maxFall, s.vy + RULES.gravity * d) };
  n.y = Math.max(RULES.kinR, n.y + n.vy * d);
  n.pillars = n.pillars.map((p) => ({ ...p, x: p.x - speed * d })).filter((p) => p.x > -RULES.pillarW - 10);
  n.pickups = n.pickups.map((p) => ({ ...p, x: p.x - speed * d })).filter((p) => p.x > -40 && !p.taken);

  const last = n.pillars[n.pillars.length - 1];
  if (n.t > RULES.firstPillarAfter && (!last || last.x < n.w + RULES.pillarW - RULES.spacing)) n = spawn(n);

  // Passing a tower scores a point.
  let score = n.score;
  let combo = n.combo;
  n.pillars = n.pillars.map((p) => {
    if (!p.passed && p.x + RULES.pillarW < n.kinX - RULES.kinR) {
      score += 1;
      combo += 1;
      return { ...p, passed: true };
    }
    return p;
  });
  n.score = score;
  n.combo = combo;

  // Picking things up.
  n.pickups = n.pickups.map((p) => {
    if (p.taken || Math.hypot(p.x - n.kinX, p.y - n.y) > RULES.kinR + 16) return p;
    if (p.kind === 'star') n.stars += 1;
    else n.shield = true;
    return { ...p, taken: true };
  });

  // Bumping into a cloud or the grass.
  const crashed = n.y + RULES.kinR >= n.h - RULES.ground || (n.t > n.safeUntil && n.pillars.some((p) => hits(n, p)));
  if (crashed) {
    if (n.shield && n.y + RULES.kinR < n.h - RULES.ground) return { ...n, shield: false, safeUntil: n.t + 0.9, combo: 0, vy: RULES.flap * 0.6 };
    return { ...n, over: true, combo: 0 };
  }
  return n;
}

/** Final points: towers passed plus stars picked up. */
export const points = (s: Flight) => s.score + s.stars;
