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

type SayOpts = { voice?: Voice; onDone?: () => void; evenLocked?: boolean };

/** When Kin last began to talk, so a closing screen doesn't cut off the next one's first words. */
let startedAt = 0;
export const lastSpokeAt = () => startedAt;
/** Another way to speak (a Nigerian voice from Kin's server). Returns false to use the phone's own voice. */
let otherVoice: ((text: string, onDone?: () => void) => boolean) | null = null;
let stopOther: (() => void) | null = null;
export function setOtherVoice(speak: typeof otherVoice, stop: typeof stopOther) {
  otherVoice = speak;
  stopOther = stop;
}

/** A private page that opened behind the lock screen must not read itself out. */
let muted = false;
export const muteForLock = (on: boolean) => void (muted = on);

let talking = 0;
/** True while Kin is speaking, whichever voice it uses. */
export const isTalking = () => talking !== 0 && Date.now() < talkingUntil;
/** In case the phone never says it finished. Slow speech is about 10 letters a second. */
let talkingUntil = 0;

export function say(text: string, opts: SayOpts = {}) {
  if (muted && !opts.evenLocked) return opts.onDone?.();
  hush();
  startedAt = Date.now();
  const mine = (talking = startedAt + Math.random());
  talkingUntil = startedAt + 12_000 + text.length * 110;
  const onDone = () => {
    if (talking === mine) talking = 0;
    opts.onDone?.();
  };
  if (otherVoice?.(text, onDone)) return;
  sayWithPhone(text, { ...opts, onDone });
}

/** The phone's own voice. */
export function sayWithPhone(text: string, opts: SayOpts = {}) {
  const s = useSettings.getState();
  const st = styles[opts.voice ?? s.voice];
  // Kin answers in whatever language you used, so pick the voice from the words themselves.
  const fallback = s.talkLanguage ?? speechLocale[s.language];
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    opts.onDone?.();
  };
  Speech.speak(text.replace(/[*_#`]/g, ''), {
    language: voiceLocaleFor(text, fallback),
    pitch: st.pitch,
    rate: st.rate * rates[s.speechRate],
    onDone: end,
    onStopped: end,
    // Without this, anything waiting for Kin to finish would wait for ever on a phone with no voice installed.
    onError: end,
  });
}

export const hush = () => {
  talking = 0;
  stopOther?.();
  return Speech.stop();
};

/** For a screen that is closing: stop talking, unless the next screen has just begun to. */
export const hushOnLeave = () => {
  if (Date.now() - startedAt > 700) hush();
};
