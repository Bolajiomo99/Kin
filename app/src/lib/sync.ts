import { api, hasSession } from './api';
import { usePet } from '@/state/pet';
import { useSettings } from '@/state/settings';

// Backs up the fox and the settings to the account so a new phone gets the same Kin.
// The Claude key and private memories are never part of this.

type Snapshot = { pet: Record<string, unknown>; settings: Record<string, unknown>; updatedAt: number };

const plain = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v !== 'function'));

export async function pushKin() {
  if (!hasSession()) return;
  const { justLeveled, missed, ...pet } = usePet.getState();
  const body: Snapshot = { pet: plain(pet), settings: plain(useSettings.getState()), updatedAt: Date.now() };
  await api('/kin', { method: 'PUT', body }).catch(() => {});
}

/** Returns true if the account had a Kin and we restored it. */
export async function pullKin(): Promise<boolean> {
  if (!hasSession()) return false;
  const snap = await api<Snapshot | null>('/kin').catch(() => null);
  if (!snap?.pet) return false;
  usePet.setState(snap.pet as Partial<ReturnType<typeof usePet.getState>>);
  useSettings.setState({ ...(snap.settings as object), onboarded: true });
  return true;
}
