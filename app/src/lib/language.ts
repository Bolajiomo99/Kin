import { DevSettings, I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { getLocales } from 'expo-localization';
import { isRtl, langFromLocale, translate } from '@/i18n';
import { KinOverlay } from '../../modules/kin-overlay';
import type { Lang } from '@/i18n/strings';
import { useSettings } from '@/state/settings';
import { useRoutines, type RoutineId } from '@/state/routines';

// Switching the whole app's language. Arabic reads right to left, which Android only
// applies to the layout after a restart, so the app reloads itself when the direction changes.

async function restart() {
  try {
    await Updates.reloadAsync();
  } catch {
    // Development builds don't have expo-updates switched on.
    DevSettings.reload();
  }
}

/** Android's own notifications (floating Kin, "Hey Kin") are drawn natively, so hand them their words too. */
function sendNativeTexts(lang: Lang) {
  try {
    KinOverlay?.setTexts({
      floating: translate(lang, 'Floating on your screen'),
      listening: translate(lang, 'Listening for "Hey Kin"'),
      heard: translate(lang, "I'm listening…"),
      channel: translate(lang, 'Kin is here'),
      reopen: translate(lang, 'Open Kin once, so I can hear "Hey Kin" again.'),
      wakeChannel: 'Hey Kin',
      updated: translate(lang, 'Kin is updated. Tap to open.'),
    });
  } catch {
    // Older native builds don't have setTexts yet; their notifications stay in English.
  }
}

/** True when the screen layout doesn't match the language yet and needs a restart. */
export const needsFlip = (lang: Lang) => I18nManager.isRTL !== isRtl(lang);

function setDirection(lang: Lang) {
  I18nManager.allowRTL(isRtl(lang));
  I18nManager.forceRTL(isRtl(lang));
  I18nManager.swapLeftAndRightInRTL(true);
}

/**
 * Set the app language. Resolves true if the app is about to restart to flip the layout.
 * During onboarding pass `restart: false`, and call `applyDirection` at the end instead.
 */
export async function setLanguage(lang: Lang, { restart: now = true } = {}): Promise<boolean> {
  useSettings.getState().set({ language: lang, languagePicked: true });
  sendNativeTexts(lang);
  // Daily routine notifications carry text, so schedule them again in the new language.
  const { routines, set } = useRoutines.getState();
  for (const id of Object.keys(routines) as RoutineId[]) if (routines[id].on) await set(id, {}).catch(() => {});
  if (!now || !needsFlip(lang)) return false;
  setDirection(lang);
  setTimeout(restart, 600);
  return true;
}

/** Flip the layout now if the language needs it (end of onboarding). Resolves true if restarting. */
export function applyDirection(): boolean {
  const lang = useSettings.getState().language;
  if (!needsFlip(lang)) return false;
  setDirection(lang);
  setTimeout(restart, 400);
  return true;
}

/**
 * Called once the saved settings are loaded. Until someone picks a language, the app follows
 * the phone's own language when Kin speaks it. Also makes sure the layout direction matches.
 */
export async function startLanguage() {
  const s = useSettings.getState();
  if (!s.languagePicked && !s.onboarded) s.set({ language: langFromLocale(getLocales()[0]?.languageTag) });
  const lang = useSettings.getState().language;
  sendNativeTexts(lang);
  if (!needsFlip(lang)) return AsyncStorage.removeItem(FLIP_KEY).catch(() => {});
  setDirection(lang);
  // Restart once to apply it. If the phone still shows the old direction after that, carry on
  // rather than restart forever; the words are still in the right language.
  if ((await AsyncStorage.getItem(FLIP_KEY).catch(() => null)) === lang) return;
  await AsyncStorage.setItem(FLIP_KEY, lang).catch(() => {});
  await restart();
}

const FLIP_KEY = 'kin.layoutFlip';
