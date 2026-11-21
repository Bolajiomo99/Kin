import { gfetch } from './google';
import { buildEmail, plainBody } from './mime';

const G = 'https://gmail.googleapis.com/gmail/v1/users/me';

export type MailSummary = { id: string; threadId: string; from: string; subject: string; date: string; snippet: string; unread: boolean };
type Header = { name: string; value: string };
type Msg = { id: string; threadId: string; snippet?: string; labelIds?: string[]; payload?: { headers?: Header[]; mimeType?: string; body?: { data?: string }; parts?: never[] } };

const header = (m: Msg, name: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

function summary(m: Msg): MailSummary {
  return { id: m.id, threadId: m.threadId, from: header(m, 'From'), subject: header(m, 'Subject') || '(no subject)', date: header(m, 'Date'), snippet: m.snippet ?? '', unread: !!m.labelIds?.includes('UNREAD') };
}

export async function searchMail(q: string, max = 10): Promise<MailSummary[]> {
  const list = await gfetch<{ messages?: { id: string }[] }>(`${G}/messages?maxResults=${Math.min(max, 25)}&q=${encodeURIComponent(q)}`);
  const ids = list.messages ?? [];
  const msgs = await Promise.all(ids.map((m) => gfetch<Msg>(`${G}/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`)));
  return msgs.map(summary);
}

export async function readMail(id: string) {
  const m = await gfetch<Msg>(`${G}/messages/${id}?format=full`);
  return { ...summary(m), to: header(m, 'To'), messageId: header(m, 'Message-ID'), body: plainBody(m.payload ?? {}).slice(0, 8000) };
}

export async function sendMail(m: { to: string; subject: string; body: string; cc?: string; replyToId?: string }) {
  let threadId: string | undefined;
  let inReplyTo: string | undefined;
  if (m.replyToId) {
    const orig = await readMail(m.replyToId);
    threadId = orig.threadId;
    inReplyTo = orig.messageId || undefined;
  }
  return gfetch<{ id: string }>(`${G}/messages/send`, { body: { raw: buildEmail({ ...m, inReplyTo }), threadId } });
}

export async function draftMail(m: { to: string; subject: string; body: string }) {
  return gfetch<{ id: string }>(`${G}/drafts`, { body: { message: { raw: buildEmail(m) } } });
}

export async function archiveMail(id: string) {
  return gfetch(`${G}/messages/${id}/modify`, { body: { removeLabelIds: ['INBOX'] } });
}

export async function markRead(id: string) {
  return gfetch(`${G}/messages/${id}/modify`, { body: { removeLabelIds: ['UNREAD'] } });
}
