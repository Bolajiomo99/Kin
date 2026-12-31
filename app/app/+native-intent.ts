import { wakeTarget } from '@/lib/lockPure';

// Links that open Kin from outside. "Hey Kin" always sends the same link, and opening the same link
// twice does nothing, so each wake becomes its own visit to the listening screen.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    return wakeTarget(path) ?? path;
  } catch {
    return path;
  }
}
