import { gfetch } from './google';

const C = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export type CalEvent = { id: string; title: string; start: string; end: string; allDay: boolean; location: string | null; link: string | null };
type Raw = { id: string; summary?: string; location?: string; hangoutLink?: string; start: { dateTime?: string; date?: string }; end: { dateTime?: string; date?: string } };

const tidy = (e: Raw): CalEvent => ({
  id: e.id,
  title: e.summary ?? '(no title)',
  start: e.start.dateTime ?? e.start.date ?? '',
  end: e.end.dateTime ?? e.end.date ?? '',
  allDay: !e.start.dateTime,
  location: e.location ?? null,
  link: e.hangoutLink ?? null,
});

export async function listEvents(fromIso: string, toIso: string, max = 25): Promise<CalEvent[]> {
  const q = new URLSearchParams({ timeMin: fromIso, timeMax: toIso, singleEvents: 'true', orderBy: 'startTime', maxResults: String(max) });
  const r = await gfetch<{ items?: Raw[] }>(`${C}?${q}`);
  return (r.items ?? []).map(tidy);
}

export async function createEvent(e: { title: string; startIso: string; endIso: string; location?: string | null; attendees?: string[]; reminderMinutes?: number | null }) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const body = {
    summary: e.title,
    location: e.location ?? undefined,
    start: { dateTime: e.startIso, timeZone: tz },
    end: { dateTime: e.endIso, timeZone: tz },
    attendees: e.attendees?.map((email) => ({ email })),
    reminders: e.reminderMinutes != null ? { useDefault: false, overrides: [{ method: 'popup', minutes: e.reminderMinutes }] } : { useDefault: true },
  };
  return tidy(await gfetch<Raw>(`${C}${e.attendees?.length ? '?sendUpdates=all' : ''}`, { body }));
}

export async function deleteEvent(id: string) {
  await gfetch(`${C}/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
