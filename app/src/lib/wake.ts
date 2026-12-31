import { KinOverlay } from '../../modules/kin-overlay';
import { tNow } from '@/i18n';
import { useSettings } from '@/state/settings';

// What "Hey Kin" needs from the phone, most important first. Each one comes with a way to fix it.

export type WakeProblem = { id: 'off' | 'locked' | 'open' | 'screen' | 'battery' | 'engine'; fix: string; go: () => void };

export function wakeProblems(): WakeProblem[] {
  const fox = KinOverlay;
  if (!fox) return [];
  const { wake, set } = useSettings.getState();
  const put = (p: Partial<typeof wake>) => set({ wake: { ...useSettings.getState().wake, ...p } });
  const out: WakeProblem[] = [];
  if (!wake.enabled) return [{ id: 'off', fix: tNow('“Hey Kin” is off. Turn it on.'), go: () => put({ enabled: true }) }];
  if (!wake.screenOff) out.push({ id: 'locked', fix: tNow('It is set to rest when the screen is off. Turn on “works when the phone is locked”.'), go: () => put({ screenOff: true }) });
  if (fox.wakeStatus() === 'error') out.push({ id: 'engine', fix: tNow('I could not start listening. The first time, I need internet to fetch my ears, about 40 megabytes. Connect, then turn it off and on.'), go: () => (put({ enabled: false }), setTimeout(() => put({ enabled: true }), 800)) });
  if (!fox.canDrawOverlays()) out.push({ id: 'open', fix: tNow('Allow Kin to display over other apps, so I can open when you call me.'), go: () => fox.openOverlaySettings() });
  if (fox.canWakeScreen?.() === false) out.push({ id: 'screen', fix: tNow('Allow Kin to use the full screen, so I can answer on the lock screen.'), go: () => fox.openWakeScreenSettings?.() });
  if (!(fox.isBatteryFree?.() ?? true)) out.push({ id: 'battery', fix: tNow('Your phone may stop me to save battery. Find Kin in the list and choose Unrestricted, or Don’t optimise.'), go: () => fox.openBatterySettings() });
  return out;
}
