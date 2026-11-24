// Voiceprint with Picovoice Eagle, on our server. The phone sends short clips of plain
// 16 kHz, 16-bit mono sound; we learn the voice once, then check it before money moves.
// Only the voice profile (sealed) is kept, never the recordings.

export type VoiceEngine = {
  /** Feeds a clip to the learner; returns how far along it is (0–100). */
  enroll(userId: string, pcm: Int16Array): number;
  /** The finished profile, once enrolment reached 100. */
  finish(userId: string): Uint8Array | null;
  cancel(userId: string): void;
  /** 0–1: how much the clip sounds like the profile. */
  score(pcm: Int16Array, profile: Uint8Array): number;
};

export const VOICE_PASS = 0.65;
/** At least 1.5 seconds of speech for a check, at most 15 seconds per clip. */
export const MIN_SAMPLES = 24_000;
export const MAX_SAMPLES = 240_000;

/** Little-endian 16-bit samples from base64. */
export function pcmFrom(b64: string): Int16Array | null {
  const buf = Buffer.from(b64, 'base64');
  if (buf.length < 2 || buf.length % 2) return null;
  const out = new Int16Array(buf.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = buf.readInt16LE(i * 2);
  return out;
}

/** Real engine, loaded only when a Picovoice key is set. */
export async function eagleEngine(accessKey: string): Promise<VoiceEngine> {
  const { Eagle, EagleProfiler } = await import('@picovoice/eagle-node');
  const learners = new Map<string, InstanceType<typeof EagleProfiler>>();
  let checker: InstanceType<typeof Eagle> | null = null;
  return {
    enroll(userId, pcm) {
      let p = learners.get(userId);
      if (!p) {
        p = new EagleProfiler(accessKey);
        learners.set(userId, p);
      }
      return p.enroll(pcm);
    },
    finish(userId) {
      const p = learners.get(userId);
      if (!p) return null;
      try {
        if (p.flush() < 100) return null;
        return p.export();
      } finally {
        p.release();
        learners.delete(userId);
      }
    },
    cancel(userId) {
      learners.get(userId)?.release();
      learners.delete(userId);
    },
    score(pcm, profile) {
      if (!checker) checker = new Eagle(accessKey);
      const scores = checker.process(pcm, [profile]);
      return Math.max(0, Math.min(1, Number(scores[0] ?? 0)));
    },
  };
}
