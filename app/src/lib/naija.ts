import { File, Paths } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSettings } from '@/state/settings';
import { api, hasSession } from './api';
import { hash } from './sightDayPure';
import { whyNot } from './sightPure';
import { sayWithPhone, setOtherVoice } from './voice';

// Kin in Yorùbá, Igbo or Hausa. Phones have no voices for these, so Kin's server makes the
// sound. If it can't, the phone's own voice says the line at once: Kin never goes quiet.

export type Naija = 'yo' | 'ig' | 'ha';

let player: AudioPlayer | null = null;
let turn = 0;
let restUntil = 0;
let urgent = false;
/** In an SOS every second counts, so Kin uses the phone's own voice. */
export const urgentVoice = (on: boolean) => void (urgent = on);

function stop() {
  turn += 1;
  player?.remove();
  player = null;
}

async function clip(text: string, lang: Naija): Promise<string> {
  const f = new File(Paths.cache, `kin-say-${lang}-${hash(text)}.mp3`);
  if (!f.exists) {
    const r = await api<{ audio: string }>('/sight/say', { body: { text, lang }, timeoutMs: 9000 });
    f.create({ overwrite: true });
    f.write(Uint8Array.from(atob(r.audio), (c) => c.charCodeAt(0)));
  }
  return f.uri;
}

async function play(uri: string, onDone?: () => void) {
  await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  const p = createAudioPlayer({ uri });
  player = p;
  p.addListener('playbackStatusUpdate', (s) => {
    if (!s.didJustFinish) return;
    p.remove();
    if (player === p) player = null;
    onDone?.();
  });
  p.play();
}

setOtherVoice((text, onDone) => {
  const s = useSettings.getState();
  const lang = s.sight.naija;
  if (!lang || s.mode !== 'sight' || urgent || !hasSession() || text.length < 4 || text.length > 900 || Date.now() < restUntil) return false;
  const mine = ++turn;
  clip(text, lang)
    .then((uri) => (mine === turn ? play(uri, onDone) : onDone?.()))
    .catch(() => {
      restUntil = Date.now() + 60_000; // slow or no internet: use the phone's voice for a minute
      if (mine === turn) sayWithPhone(text, { onDone });
      else onDone?.();
    });
  return true;
}, stop);

/** Says hello in the language, or gives back why it can't. */
export async function tryNaija(lang: Naija): Promise<string | null> {
  try {
    restUntil = 0;
    stop();
    await play(await clip('Hello, this is Kin. I will talk to you like this from now on.', lang));
    return null;
  } catch (e) {
    return whyNot(e);
  }
}
