import * as Speech from 'expo-speech';
import { speechLocale, voiceLocaleFor } from '@/i18n';
import { useSettings, type Voice } from '@/state/settings';

// Kin's spoken voice. A higher pitch keeps it cute; each style nudges pitch and speed.
const styles: Record<Voice, { pitch: number; rate: number }> = {
  soft: { pitch: 1.35, rate: 0.95 },
  bubbly: { pitch: 1.6, rate: 1.08 },
  sleepy: { pitch: 1.2, rate: 0.82 },
  brave: { pitch: 1.15, rate: 1.0 },
};
const rates = { slow: 0.85, normal: 1, fast: 1.15 };

export function say(text: string, opts: { voice?: Voice; onDone?: () => void } = {}) {
  const s = useSettings.getState();
  const st = styles[opts.voice ?? s.voice];
  Speech.stop();
  // Kin answers in whatever language you used, so pick the voice from the words themselves.
  const fallback = s.talkLanguage ?? speechLocale[s.language];
  Speech.speak(text.replace(/[*_#`]/g, ''), {
    language: voiceLocaleFor(text, fallback),
    pitch: st.pitch,
    rate: st.rate * rates[s.speechRate],
    onDone: opts.onDone,
    onStopped: opts.onDone,
  });
}

export const hush = () => Speech.stop();
