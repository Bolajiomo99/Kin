import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { kinStorage } from '@/lib/persist';
import { KinOverlay } from '../../modules/kin-overlay';
import { checkSamples, currentRole, pickThreshold, type KnownVoice, type Role } from '@/lib/voiceIdPure';
import { useSettings } from './settings';

// The voices "Hey Kin" answers (shared by Kin and Kin Sight). Fingerprints stay on the phone:
// they are handed to the native "Hey Kin" listener, which checks each wake against them.

type VoiceStore = {
  voices: KnownVoice[];
  threshold: number;
  add: (name: string, role: Role, samples: number[][]) => { ok: true } | { ok: false; redo: number };
  remove: (name: string) => void;
  forgetAll: () => void;
  /** Re-sends the voices to the native listener (after an app update, say). */
  sync: () => void;
};

export const canLearnVoice = () => typeof KinOverlay?.voiceSample === 'function';

/** Records one sentence and gives its fingerprint. Throws 'no_mic' or 'no_engine'. */
export async function sampleVoice(seconds = 4): Promise<number[] | null> {
  if (!KinOverlay?.voiceSample) throw new Error('no_engine');
  const perm = await requestRecordingPermissionsAsync();
  if (!perm.granted) throw new Error('no_mic');
  return KinOverlay.voiceSample(seconds);
}

function push(voices: KnownVoice[], threshold: number) {
  if (!KinOverlay?.setVoices) return;
  if (!voices.length) KinOverlay.clearVoices?.();
  else KinOverlay.setVoices(JSON.stringify({ threshold, voices: voices.map((v) => ({ name: v.name, role: v.role, vec: v.vec })) }));
}

export const useVoices = create<VoiceStore>()(
  persist(
    (set, get) => ({
      voices: [],
      threshold: 0.55,
      add: (name, role, samples) => {
        const r = checkSamples(samples);
        if (!r.ok) return { ok: false, redo: r.redo };
        const clean = name.trim().slice(0, 30) || (role === 'owner' ? 'Me' : 'Family');
        const rest = get().voices.filter((v) => v.name !== clean && !(role === 'owner' && v.role === 'owner'));
        const voices = [...rest, { name: clean, role, vec: r.vec, addedAt: Date.now() }];
        // The owner's samples set how strict Kin is.
        const threshold = role === 'owner' ? pickThreshold(r.agree) : get().threshold;
        set({ voices, threshold });
        push(voices, threshold);
        const s = useSettings.getState();
        if (role === 'owner') s.set({ wake: { ...s.wake, trained: true, onlyMyVoice: true } });
        return { ok: true };
      },
      remove: (name) => {
        const voices = get().voices.filter((v) => v.name !== name);
        set({ voices });
        push(voices, get().threshold);
      },
      forgetAll: () => {
        set({ voices: [] });
        KinOverlay?.clearVoices?.();
        const s = useSettings.getState();
        s.set({ wake: { ...s.wake, trained: false } });
      },
      sync: () => push(get().voices, get().threshold),
    }),
    { name: 'kin.voices', storage: kinStorage, partialize: (s) => ({ voices: s.voices, threshold: s.threshold }) as unknown as VoiceStore },
  ),
);

export const owner = () => useVoices.getState().voices.find((v) => v.role === 'owner') ?? null;

/** Whose voice woke Kin in the last two minutes: 'owner', 'family', or null (not known / not checked). */
export function speakerRole(): Role | null {
  const voices = useVoices.getState().voices;
  if (!voices.length) return 'owner';
  return currentRole(KinOverlay?.lastWake?.() ?? null, voices);
}
