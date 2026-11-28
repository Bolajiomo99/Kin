import { File, Paths } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { toneWav, type Dir } from './echoTrailPure';

// Plays Echo Trail's panned tones. Each tone is written once to the cache as a small WAV file.

const made = new Map<string, string>();
let player: AudioPlayer | null = null;

function uriFor(dir: Dir, freq: number) {
  const key = `${dir}-${Math.round(freq)}`;
  const have = made.get(key);
  if (have) return have;
  const f = new File(Paths.cache, `echo-${key}.wav`);
  if (!f.exists) {
    f.create({ overwrite: true });
    f.write(toneWav(dir, freq));
  }
  made.set(key, f.uri);
  return f.uri;
}

export async function playTone(dir: Dir, freq: number) {
  const uri = uriFor(dir, freq);
  if (!player) {
    await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    player = createAudioPlayer({ uri });
  } else player.replace({ uri });
  player.seekTo(0).catch(() => {});
  player.play();
}

export function stopTones() {
  player?.remove();
  player = null;
}

let rain: AudioPlayer | null = null;

/** Soft rain for sleep (a treat from the star shop). Loops until stopped. */
export async function playRain(on: boolean) {
  if (!on) {
    rain?.remove();
    rain = null;
    return;
  }
  const { rainWav } = await import('./surprisesPure');
  const f = new File(Paths.cache, 'kin-rain.wav');
  if (!f.exists) {
    f.create({ overwrite: true });
    f.write(rainWav());
  }
  await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true }).catch(() => {});
  rain = rain ?? createAudioPlayer({ uri: f.uri });
  rain.loop = true;
  rain.play();
}
