import { useEffect, useState } from 'react';
import { loadSession } from '@/lib/api';
import { usePet } from './pet';
import { useSettings } from './settings';

const hydrated = (s: { persist: { hasHydrated: () => boolean; onFinishHydration: (cb: () => void) => () => void } }) =>
  s.persist.hasHydrated() ? Promise.resolve() : new Promise<void>((res) => s.persist.onFinishHydration(() => res()));

/** True once saved settings, the fox and the session are loaded, so we don't flash onboarding. */
export function useAppReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all([hydrated(useSettings), hydrated(usePet), loadSession().catch(() => null)]).then(() => {
      usePet.getState().open();
      setReady(true);
    });
  }, []);
  return ready;
}
