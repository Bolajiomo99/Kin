import { KinOverlay } from '../../modules/kin-overlay';

export const phoneLocked = () => {
  try {
    return KinOverlay?.isLocked?.() ?? false;
  } catch {
    return false;
  }
};

/** Shows the phone's own unlock (finger, face, PIN or pattern). True once it is open. */
export async function unlockPhone(): Promise<boolean> {
  if (!phoneLocked()) return true;
  return (await KinOverlay?.requestUnlock?.().catch(() => false)) ?? false;
}
