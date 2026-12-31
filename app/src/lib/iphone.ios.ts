import { useEffect } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { Asset } from 'expo-asset';
import { setAudioModeAsync } from 'expo-audio';
import { File } from 'expo-file-system';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { widgetsDirectory } from 'expo-widgets';
import { KinIos } from '../../modules/kin-ios';
import KinWidget from '@/widgets/KinWidget';
import KinLive, { type KinLiveProps } from '@/widgets/KinLive';
import { moodLine } from '@/pet/lines';
import { levelOf, moodOf } from '@/pet/engine';
import { usePet } from '@/state/pet';
import { useSettings } from '@/state/settings';
import { tNow } from '@/i18n';
import { nightHour, shortcutPage, widgetDay } from './iphonePure';
import type { IslandState } from './iphone';

// What an iPhone gives Kin instead of floating and listening for its name: Siri shortcuts,
// the Home Screen and Lock Screen fox, and the Dynamic Island.

const TALK = 'kin://chat?voice=1';
const ART = {
  happy: require('../../assets/widget/happy.png'),
  sleepy: require('../../assets/widget/sleepy.png'),
  alert: require('../../assets/widget/alert.png'),
  small: require('../../assets/widget/small.png'),
} as const;

/** When Siri last opened Kin, so an update doesn't restart Kin while someone is talking to it. */
let calledAt = 0;
export const siriAt = () => calledAt;

let art: Record<keyof typeof ART, string> | null = null;

/** Widgets can't see the app's own files, so the pictures are copied to the folder they share. */
async function pictures() {
  if (art || !widgetsDirectory) return art;
  const out = {} as Record<keyof typeof ART, string>;
  for (const k of Object.keys(ART) as (keyof typeof ART)[]) {
    const asset = await Asset.fromModule(ART[k]).downloadAsync();
    const to = new File(widgetsDirectory, `kin-${k}.png`);
    if (!to.exists && asset.localUri) await new File(asset.localUri).copy(to);
    out[k] = to.uri;
  }
  return (art = out);
}

function lineAt(hour: number) {
  const s = useSettings.getState();
  const pet = usePet.getState();
  // The Lock Screen is public, so the fox doesn't say the person's name there.
  if (nightHour(hour)) return tNow('Zzz… dreaming of moon berries');
  return moodLine(s.language, moodOf(pet, hour, { missed: false }), { user: '', level: levelOf(pet.xp) }, hour).replace(/\s*[,،，、]\s*(?=[!.?！。？]|$)/g, '').replace(/\s+([!.?])/g, '$1');
}

async function syncWidget() {
  const pics = await pictures().catch(() => null);
  const name = useSettings.getState().kinName || 'Kin';
  const hungry = moodOf(usePet.getState(), 12, { missed: false }) === 'hungry';
  const hint = tNow('Tap to talk');
  KinWidget.updateTimeline(
    widgetDay(new Date()).map(({ at, hour }) => ({
      date: at,
      props: { art: pics ? (nightHour(hour) ? pics.sleepy : hungry ? pics.alert : pics.happy) : '', small: pics?.small ?? '', name, line: lineAt(hour), hint, url: TALK },
    })),
  );
}

const islandProps = (): KinLiveProps => ({
  art: '',
  small: art?.small ?? '',
  name: useSettings.getState().kinName || 'Kin',
  line: lineAt(new Date().getHours()),
  hint: tNow('Tap to talk'),
});

/** Puts the fox in the Dynamic Island and on the Lock Screen, or takes it away. */
export function setIsland(on: boolean): IslandState {
  try {
    const live = KinLive.getInstances();
    if (!on) {
      live.forEach((l) => l.end('immediate').catch(() => {}));
      return 'off';
    }
    if (live.length) live[0].update(islandProps()).catch(() => {});
    else KinLive.start(islandProps(), TALK);
    return 'on';
  } catch {
    // Live Activities are switched off for Kin in iPhone Settings.
    return on ? 'blocked' : 'off';
  }
}

/** Kin is heard with the silent switch on, and out of the loudspeaker after listening. */
const soundOn = () => setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'duckOthers' }).catch(() => {});

export function useIphone(): void {
  const island = useSettings((s) => s.island);
  const language = useSettings((s) => s.language);
  const kinName = useSettings((s) => s.kinName);
  const onboarded = useSettings((s) => s.onboarded);

  useEffect(() => {
    soundOn();
    const sub = ExpoSpeechRecognitionModule.addListener('end', () => void soundOn());
    return () => sub.remove();
  }, []);

  // Siri: go to the page the shortcut asked for, both when it starts Kin and when Kin is already open.
  useEffect(() => {
    if (!KinIos || !onboarded) return;
    const go = () => {
      const page = shortcutPage(KinIos!.takeShortcut() ?? '');
      if (!page) return;
      calledAt = Date.now();
      router.navigate(page as never);
    };
    const first = setTimeout(go, 50);
    const sub = KinIos.addListener('onShortcut', go);
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [onboarded]);

  // The fox outside the app is refreshed whenever Kin opens or closes.
  useEffect(() => {
    if (!onboarded) return;
    const sync = async () => {
      await syncWidget().catch(() => {});
      if (island && AppState.currentState === 'active') setIsland(true);
    };
    sync();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' || s === 'background') sync();
    });
    return () => sub.remove();
  }, [island, language, kinName, onboarded]);
}
