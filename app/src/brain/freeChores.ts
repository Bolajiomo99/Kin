// Small jobs Kin can do on the phone itself, with no key and no internet.

/** The ideas an empty chat offers. Each one has to work without a key too. */
export const STARTERS = ['What can you do?', 'Remind me to drink water at 3pm', "What's on my plate today?", 'Tell me a fun fact'];

export type Chore = { kind: 'remind'; title: string; due: number } | { kind: 'tasks' } | { kind: 'fact' };

/** "Remind me to drink water at 3pm" and friends. A time that has passed means tomorrow. */
export function choreIn(said: string, now = new Date()): Chore | null {
  const t = said.replace(/^(hey|ok|okay)?\s*,?\s*kin\b[,!.]?\s*/i, '').replace(/[?!.]+$/, '').trim();
  if (/^(what('s| is) on my (plate|list)|(what are|show)( me)? my (tasks|reminders))( today)?$/i.test(t)) return { kind: 'tasks' };
  if (/^(tell|give) me (a|another|one) (fun )?fact$/i.test(t)) return { kind: 'fact' };
  const soon = /^remind me (?:to )?(.+?) in (\d{1,3}) (minute|min|hour)s?$/i.exec(t);
  if (soon) return { kind: 'remind', title: soon[1], due: now.getTime() + Number(soon[2]) * (/^h/i.test(soon[3]) ? 60 : 1) * 60_000 };
  const at = /^remind me (?:to )?(.+?)( tomorrow)? (?:at|by) (\d{1,2})(?:[:.](\d{2}))? ?(am|pm)?( tomorrow)?$/i.exec(t);
  if (!at) return null;
  let h = Number(at[3]);
  const m = Number(at[4] ?? 0);
  const half = at[5]?.toLowerCase();
  if (h > (half ? 12 : 23) || m > 59) return null;
  if (half) h = (h % 12) + (half === 'pm' ? 12 : 0);
  const due = new Date(now);
  due.setHours(h, m, 0, 0);
  if (at[2] || at[6] || due.getTime() <= now.getTime()) due.setDate(due.getDate() + 1);
  return { kind: 'remind', title: at[1], due: due.getTime() };
}
