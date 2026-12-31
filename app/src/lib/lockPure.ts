// What Kin may do while the phone is locked. Anyone near a locked phone can say "Hey Kin", so help
// that shows nothing private works straight away, and everything else waits for the phone's own lock.

/** Screens that show nothing private: SOS, the camera helpers, weather, the light finder, scam check. */
const OPEN_WHEN_LOCKED = ['/hey', '/sight/sos', '/sight/look', '/sight/weather', '/sight/light', '/sight/scam', '/sight/volunteer', '/sight/check'];

export const openWhenLocked = (path: string) => OPEN_WHEN_LOCKED.includes(path.replace(/\/+$/, ''));

/** "Hey Kin" and the floating fox open chat?voice=1. That goes to the listening screen, fresh each time. */
export function wakeTarget(url: string, now = Date.now()): string | null {
  return /(^|\/)chat\/?\?(.*&)?voice=1(&|$|#)/.test(url) ? `/hey?at=${now}` : null;
}

/** The words after "Hey Kin", if the phone heard them too ("Hey Kin, what time is it"). */
export const withoutName = (said: string) => said.trim().replace(/^(?:hey|hi|ok|okay)[, ]+(?:kin|ken|kim|keen|king)\b[,.!? ]*/i, '');
