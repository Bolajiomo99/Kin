// "Hey Kin" for your voice only: the maths and the rules, with no phone parts. The phone turns
// each spoken sentence into a voice fingerprint (a list of numbers); here we check the three
// sentences agree, average them, pick how close a new voice must be, and say what each voice may do.

export type Role = 'owner' | 'family';
export type KnownVoice = { name: string; role: Role; vec: number[]; addedAt: number };

export function cosine(a: number[], b: number[]) {
  if (a.length !== b.length || !a.length) return -1;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : -1;
}

/** Average direction of several fingerprints (each scaled to length 1 first). */
export function meanVector(vs: number[][]): number[] {
  if (!vs.length) return [];
  const n = vs[0].length;
  const out = new Array<number>(n).fill(0);
  for (const v of vs) {
    const len = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
    for (let i = 0; i < n; i++) out[i] += v[i] / len;
  }
  return out.map((x) => x / vs.length);
}

/**
 * Do the samples sound like one person? Each must be close to the average of the others.
 * Gives the voice (average) and the weakest agreement, or which sample to say again.
 */
export function checkSamples(vs: number[][], minAgree = 0.55): { ok: true; vec: number[]; agree: number } | { ok: false; redo: number; agree: number } {
  if (vs.length < 2) return { ok: false, redo: vs.length, agree: 0 };
  let worst = 1;
  let worstAt = 0;
  vs.forEach((v, i) => {
    const others = meanVector(vs.filter((_, j) => j !== i));
    const c = cosine(v, others);
    if (c < worst) [worst, worstAt] = [c, i];
  });
  if (worst < minAgree) return { ok: false, redo: worstAt, agree: worst };
  return { ok: true, vec: meanVector(vs), agree: worst };
}

/** How close a voice must be to count. Stricter when the person's own samples agreed well; never looser than 0.45. */
export function pickThreshold(agree: number) {
  return Math.round(Math.max(0.45, Math.min(0.7, agree - 0.12)) * 100) / 100;
}

/** The closest known voice, if it passes. */
export function whoIsIt(vec: number[], voices: KnownVoice[], threshold: number): { voice: KnownVoice; score: number } | null {
  let best: { voice: KnownVoice; score: number } | null = null;
  for (const v of voices) {
    const score = cosine(vec, v.vec);
    if (!best || score > best.score) best = { voice: v, score };
  }
  return best && best.score >= threshold ? best : null;
}

export type Action = 'chat' | 'read' | 'play' | 'reminders' | 'money' | 'send_message' | 'email' | 'private' | 'settings' | 'apply_job';

const FAMILY_CAN: Action[] = ['chat', 'read', 'play', 'reminders'];

/** Family voices can chat, read, play and set reminders; only the owner can touch money, messages and private things. */
export function mayDo(role: Role | null, action: Action) {
  if (role === 'owner') return true;
  if (role === 'family') return FAMILY_CAN.includes(action);
  return false;
}

/** The speaker counts for a short while after "Hey Kin" (two minutes), then Kin asks again. */
export const SPEAKER_TTL_MS = 2 * 60_000;

export function currentRole(last: { who: string | null; at: number } | null, voices: KnownVoice[], now = Date.now()): Role | null {
  if (!last || !last.who || now - last.at > SPEAKER_TTL_MS) return null;
  return voices.find((v) => v.name === last.who)?.role ?? null;
}

export const SAY_LINES = ['The moon is bright over Lagos.', 'Kin, please remember my voice.', 'One, two, three, four, five.'] as const;
