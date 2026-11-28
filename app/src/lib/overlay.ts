import { useEffect } from 'react';
import { AppState } from 'react-native';
import { getRecordingPermissionsAsync } from 'expo-audio';
import { KinOverlay } from '../../modules/kin-overlay';
import { useSettings } from '@/state/settings';
import { useVoices } from '@/state/voice';
import { usePet } from '@/state/pet';
import { stageOf } from '@/pet/engine';

/** Keeps the floating fox and the "Hey Kin" listener in step with settings and the app being open. */
export function useOverlaySync() {
  const overlay = useSettings((s) => s.overlay);
  const wake = useSettings((s) => s.wake);
  const voiceCount = useVoices((s) => s.voices.length);

  // Floating fox: shown while you're in other apps, hidden while Kin's own app is open.
  useEffect(() => {
    if (!KinOverlay) return;
    const apply = (state: string) => {
      if (!overlay.enabled || !KinOverlay!.canDrawOverlays()) return KinOverlay!.hideBubble();
      if (state === 'active') KinOverlay!.hideBubble();
      else KinOverlay!.showBubble({ stage: stageOf(usePet.getState().xp), size: overlay.size, edge: overlay.edge, wander: overlay.wander });
    };
    apply(AppState.currentState ?? "active");
    const sub = AppState.addEventListener('change', apply);
    return () => sub.remove();
  }, [overlay]);

  // "Hey Kin": runs as a foreground service whenever it's switched on and the mic is allowed.
  useEffect(() => {
    if (!KinOverlay) return;
    let cancelled = false;
    (async () => {
      const mic = (await getRecordingPermissionsAsync()).granted;
      if (cancelled) return;
      if (wake.enabled && mic) {
        // "Only my voice" needs a taught voice; without one, Kin answers anyone as before.
        useVoices.getState().sync();
        const onlyMyVoice = wake.onlyMyVoice && useVoices.getState().voices.length > 0;
        KinOverlay!.startWakeWord({ sensitivity: wake.sensitivity, chime: wake.chime, pauseLowBattery: wake.pauseLowBattery, screenOff: wake.screenOff, onlyMyVoice });
      }
      else KinOverlay!.stopWakeWord();
    })();
    return () => {
      cancelled = true;
    };
  }, [wake.enabled, wake.sensitivity, wake.chime, wake.pauseLowBattery, wake.onlyMyVoice, voiceCount]);
}

/** Show a line in the floating bubble (when the fox is out). */
export function overlaySay(text: string) {
  if (KinOverlay?.isShowing()) KinOverlay.say(text);
}

/** Let go of the mic for a moment so the app can listen after "Hey Kin". */
export const pauseWake = (ms = 20_000) => KinOverlay?.pauseWakeWord(ms);
