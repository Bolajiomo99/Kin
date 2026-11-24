// What the phone may ask a linked laptop to do, checked here before it's queued and again on
// the laptop before it runs. Anything that can't be undone easily (shutting down, restarting)
// needs `confirmed`, which the app only sets after the person said yes out loud or on screen.

export const MEDIA_KEYS = ['play_pause', 'next', 'previous', 'volume_up', 'volume_down', 'mute'] as const;

export type Job =
  | { do: 'open_url'; url: string }
  | { do: 'open_app'; name: string }
  | { do: 'type_text'; text: string }
  | { do: 'media'; key: (typeof MEDIA_KEYS)[number] }
  | { do: 'screenshot' }
  | { do: 'status' }
  | { do: 'say'; text: string }
  | { do: 'ring' }
  | { do: 'lock' }
  | { do: 'sleep' }
  | { do: 'shutdown'; confirmed: true }
  | { do: 'restart'; confirmed: true }
  | { do: 'find_files'; query: string }
  | { do: 'send_file'; path: string }
  | { do: 'screen_task'; goal: string };

export const JOB_KINDS = ['open_url', 'open_app', 'type_text', 'media', 'screenshot', 'status', 'say', 'ring', 'lock', 'sleep', 'shutdown', 'restart', 'find_files', 'send_file', 'screen_task'] as const;

/** Words the laptop job planner can use; the app turns "do anything" into one of these. */
export const JOB_GUIDE = `open_url {url}: open a website (https only).
open_app {name}: open an app by its name.
type_text {text}: type text where the cursor is.
media {key}: one of ${MEDIA_KEYS.join(', ')}.
screenshot: send a picture of the laptop screen to the phone.
status: battery, charging, how long it has been on.
say {text}: the laptop says this out loud and shows it.
ring: the laptop plays a loud sound so it can be found.
lock, sleep: lock the screen, or put the laptop to sleep.
shutdown, restart: only with confirmed=true after the person agreed.
find_files {query}: look for files by name in the person's folders.
send_file {path}: send one file (a path from find_files) to the phone.
screen_task {goal}: anything else done by looking at the screen, clicking and typing, like "play the next episode".`;

export type Checked = { ok: true; job: Job } | { ok: false; why: string };

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function checkJob(raw: unknown): Checked {
  const j = (raw ?? {}) as Record<string, unknown>;
  const no = (why: string): Checked => ({ ok: false, why });
  switch (j.do) {
    case 'open_url': {
      const url = str(j.url, 2000);
      if (!/^https?:\/\/[^\s]+$/i.test(url)) return no('That is not a web address I can open.');
      return { ok: true, job: { do: 'open_url', url } };
    }
    case 'open_app': {
      const name = str(j.name, 80);
      return name ? { ok: true, job: { do: 'open_app', name } } : no('Which app?');
    }
    case 'type_text': {
      const text = str(j.text, 4000);
      return text ? { ok: true, job: { do: 'type_text', text } } : no('Nothing to type.');
    }
    case 'media': {
      const key = MEDIA_KEYS.find((k) => k === j.key);
      return key ? { ok: true, job: { do: 'media', key } } : no('Unknown media key.');
    }
    case 'say': {
      const text = str(j.text, 600);
      return text ? { ok: true, job: { do: 'say', text } } : no('Nothing to say.');
    }
    case 'find_files': {
      const query = str(j.query, 120);
      return query ? { ok: true, job: { do: 'find_files', query } } : no('What file are you looking for?');
    }
    case 'send_file': {
      const path = str(j.path, 1000);
      return path ? { ok: true, job: { do: 'send_file', path } } : no('Which file?');
    }
    case 'screen_task': {
      const goal = str(j.goal, 1000);
      if (!goal) return no('What should I do on the screen?');
      // Money, passwords and deleting stay with the person, always.
      if (/\b(pay|payment|transfer|buy|purchase|checkout|password|delete|erase|format|wipe|uninstall)\b/i.test(goal)) return no("I won't do that on the laptop by myself. Money, passwords and deleting stay with you.");
      return { ok: true, job: { do: 'screen_task', goal } };
    }
    case 'shutdown':
    case 'restart':
      if (j.confirmed !== true) return no(`Ask first: should I ${j.do === 'shutdown' ? 'shut down' : 'restart'} the laptop?`);
      return { ok: true, job: { do: j.do, confirmed: true } };
    case 'screenshot':
    case 'status':
    case 'ring':
    case 'lock':
    case 'sleep':
      return { ok: true, job: { do: j.do } };
    default:
      return no("That isn't something I can do on the laptop.");
  }
}

// ---- Saying why a laptop didn't answer

/** A laptop checks in at least every 25 seconds while it's awake. */
export const QUIET_SECONDS = 75;
/** How long a job waits for a laptop that's asleep or off before it's dropped. */
export const JOB_WAIT_MINUTES = 15;
/** Clipboard, text, links and files wait longer: they're useful whenever it wakes. */
export const SEND_WAIT_HOURS = 24;

export const isOnline = (lastSeen: Date | null, now = new Date()) => !!lastSeen && now.getTime() - lastSeen.getTime() < QUIET_SECONDS * 1000;

export function ago(since: Date, now = new Date()): string {
  const s = Math.max(0, Math.round((now.getTime() - since.getTime()) / 1000));
  if (s < 60) return `${s} seconds`;
  if (s < 3600) return `${Math.round(s / 60)} minutes`;
  if (s < 2 * 86400) return `${Math.round(s / 3600)} hours`;
  return `${Math.round(s / 86400)} days`;
}

/** What Kin says when the laptop isn't around, or null when it is. */
export function offlineNote(name: string, lastSeen: Date | null, canWake: boolean, now = new Date()): string | null {
  if (isOnline(lastSeen, now)) return null;
  const when = lastSeen ? `last checked in ${ago(lastSeen, now)} ago` : 'has not checked in yet';
  const wake = canWake ? ' If your phone is on the same Wi-Fi, I can try to wake it.' : '';
  return `${name} ${when}, so it's asleep, off or offline. I'll keep this for ${JOB_WAIT_MINUTES} minutes in case it wakes up.${wake}`;
}
