// The deciding part of Kin updating itself. No phone code here, so it can be tested.

export type Release = { build: number; url: string; size: number; sha256: string };

/** The newer app file for this kind of build, or null when this phone already has the latest. */
export function newerRelease(json: unknown, kind: 'full' | 'fullplus', installed: number): Release | null {
  const r = (json as Record<string, Partial<Release>> | null)?.[kind];
  if (!r || !Number.isInteger(r.build) || !Number.isInteger(installed) || installed <= 0) return null;
  if (typeof r.url !== 'string' || !r.url.startsWith('https://github.com/Bolajiomo99/kin-releases/')) return null;
  if (typeof r.size !== 'number' || !/^[0-9a-f]{64}$/.test(r.sha256 ?? '')) return null;
  return r.build! > installed ? (r as Release) : null;
}

/** Screens where a restart loses nothing: no half-typed message, payment, walk or SOS. */
const CALM = ['/', '/play', '/tasks', '/me', '/sight', '/settings', '/settings/about'];
export const isCalm = (path: string) => CALM.includes(path);

/** Long enough away that coming back to a fresh start feels normal. */
export const AWAY_MS = 2 * 60_000;
export const canSwitch = (s: { ready: boolean; awayMs: number; path: string }) => s.ready && s.awayMs >= AWAY_MS && isCalm(s.path);

export const LATER_MS = 2 * 24 * 60 * 60_000;
/** "Later" hides one build for two days. A newer build shows straight away. */
export const isHidden = (later: { build: number; at: number } | null, build: number, now: number) => !!later && later.build === build && now - later.at < LATER_MS;

export const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / 1_000_000));
