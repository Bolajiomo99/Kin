import { useEffect, useRef } from 'react';
import { AppState, Linking } from 'react-native';
import { usePathname } from 'expo-router';
import * as Updates from 'expo-updates';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { KinOverlay } from '../../modules/kin-overlay';
import { creditStore, hasPhoneHelper } from './flavor';
import { siriAt } from './iphone';
import { phoneLocked } from './lock';
import { kinStorage } from './persist';
import { canSwitch, newerRelease, type Release } from './updatePure';

// Kin keeps itself up to date in two ways:
// 1. Most changes come down quietly and are switched on when you come back to Kin after a break.
// 2. Changes deep in the phone need a new app file. Website builds offer it with one button;
//    the Play Store and iPhone builds leave that to their store, as the stores require.

const LATEST = 'https://kinmi.me/latest.json';
const CHECK_EVERY = 30 * 60_000;

/** Only in builds that have the installer; older ones open the download in the browser. */
type Installer = {
  canInstall(): boolean;
  openInstallSettings(): void;
  installUpdate(url: string, sha256: string, size: number): Promise<{ ok: boolean; detail?: string | null }>;
  updateProgress(): number;
};
const installer = (): Installer | null => {
  const m = KinOverlay as unknown as Partial<Installer> | null;
  return typeof m?.installUpdate === 'function' ? (m as Installer) : null;
};

export type Phase = 'idle' | 'permission' | 'downloading' | 'failed';
type UpdateState = {
  release: Release | null;
  phase: Phase;
  progress: number;
  later: { build: number; at: number } | null;
  hide: () => void;
};
export const useUpdate = create<UpdateState>()(
  persist(
    (set, get) => ({
      release: null,
      phase: 'idle',
      progress: 0,
      later: null,
      hide: () => set({ later: { build: get().release?.build ?? 0, at: Date.now() } }),
    }),
    { name: 'kin.update', storage: kinStorage, partialize: (s) => ({ later: s.later }) },
  ),
);

const websiteBuild = () => creditStore() === 'paystack' && !__DEV__;
export const buildNumber = () => Number(requireOptionalNativeModule<{ nativeBuildVersion?: string }>('ExpoApplication')?.nativeBuildVersion ?? 0);
/** When the running version was made, if Kin updated itself since it was installed. */
export const updatedOn = () => (Updates.isEnabled && !Updates.isEmbeddedLaunch ? Updates.createdAt : null);

/** True once a quiet update is on the phone, waiting for a good moment. */
let ready = false;

async function fetchQuietly() {
  if (!Updates.isEnabled || __DEV__ || ready) return;
  const found = await Updates.checkForUpdateAsync();
  if (found.isAvailable || found.isRollBackToEmbedded) {
    const got = await Updates.fetchUpdateAsync();
    ready = got.isNew || got.isRollBackToEmbedded;
  }
}

async function lookForRelease() {
  if (!websiteBuild()) return;
  const r = await fetch(LATEST, { headers: { 'Cache-Control': 'no-cache' } });
  if (!r.ok) return;
  useUpdate.setState({ release: newerRelease(await r.json(), hasPhoneHelper() ? 'fullplus' : 'full', buildNumber()) });
}

let lastCheck = 0;
/** `true` when both checks went through, so "Check now" can say so honestly. */
export async function checkForUpdates(force = false): Promise<boolean> {
  if (!force && Date.now() - lastCheck < CHECK_EVERY) return true;
  lastCheck = Date.now();
  const done = await Promise.allSettled([fetchQuietly(), lookForRelease()]);
  const ok = done.every((d) => d.status === 'fulfilled');
  if (!ok) lastCheck = 0;
  return ok;
}
export const quietUpdateReady = () => ready;
export const switchNow = () => Updates.reloadAsync();

const justCalled = () => phoneLocked() || Date.now() - Math.max(KinOverlay?.lastWake?.().at ?? 0, siriAt()) < 60_000;

/** Checks when Kin opens and comes back, and switches to the new version only on a calm screen. */
export function useSelfUpdate() {
  const path = usePathname();
  const at = useRef(path);
  at.current = path;
  useEffect(() => {
    let left = 0;
    checkForUpdates().catch(() => {});
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') left = Date.now();
      if (s !== 'active') return;
      const awayMs = left ? Date.now() - left : 0;
      left = 0;
      // Called by "Hey Kin": a restart now would swallow what the person is about to say.
      if (!justCalled() && canSwitch({ ready, awayMs, path: at.current }) && useUpdate.getState().phase === 'idle') {
        switchNow().catch(() => {});
        return;
      }
      // Back from Android's "allow this app to install" screen: carry on where we stopped.
      if (useUpdate.getState().phase === 'permission') {
        if (installer()?.canInstall()) installRelease();
        else useUpdate.setState({ phase: 'idle' });
      }
      checkForUpdates().catch(() => {});
    });
    return () => sub.remove();
  }, []);
}

/** The one button: download, check and install the new app file. Everything in Kin stays as it is. */
export async function installRelease() {
  const { release, phase } = useUpdate.getState();
  if (!release || phase === 'downloading') return;
  const native = installer();
  if (!native) {
    await Linking.openURL(release.url).catch(() => useUpdate.setState({ phase: 'failed' }));
    return;
  }
  if (!native.canInstall()) {
    useUpdate.setState({ phase: 'permission' });
    native.openInstallSettings();
    return;
  }
  useUpdate.setState({ phase: 'downloading', progress: 0 });
  const timer = setInterval(() => useUpdate.setState({ progress: native.updateProgress() }), 500);
  try {
    // On success Android closes Kin to swap it, so an answer usually means it did not finish.
    const r = await native.installUpdate(release.url, release.sha256, release.size);
    useUpdate.setState({ phase: r.ok || r.detail === 'cancelled' ? 'idle' : 'failed' });
  } catch {
    useUpdate.setState({ phase: 'failed' });
  } finally {
    clearInterval(timer);
  }
}
