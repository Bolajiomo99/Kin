// Africa's Talking: text messages and phone calls. The username "sandbox" uses their test system.
import type { SightConfig } from '../config.ts';

type AT = NonNullable<SightConfig['at']>;

/** A Nigerian (or any +country) number in +234... form, or null when it isn't a phone number. */
export function normalPhone(raw: string | null | undefined, country = '234'): string | null {
  const s = String(raw ?? '').replace(/[\s()\-.]/g, '');
  if (/^\+\d{8,15}$/.test(s)) return s;
  if (/^00\d{8,15}$/.test(s)) return `+${s.slice(2)}`;
  if (/^0\d{9,10}$/.test(s)) return `+${country}${s.slice(1)}`;
  if (new RegExp(`^${country}\\d{9,10}$`).test(s)) return `+${s}`;
  return null;
}

const host = (at: AT, kind: 'api' | 'voice') =>
  at.username === 'sandbox' ? `https://${kind}.sandbox.africastalking.com` : `https://${kind}.africastalking.com`;

export type SmsResult = { to: string; ok: boolean; status: string };

export async function sendSms(at: AT, to: string[], message: string, f: typeof fetch = fetch): Promise<SmsResult[]> {
  const list = [...new Set(to.map((p) => normalPhone(p)).filter((p): p is string => !!p))];
  if (!list.length) return [];
  const body = new URLSearchParams({ username: at.username, to: list.join(','), message: message.slice(0, 900) });
  if (at.senderId) body.set('from', at.senderId);
  const r = await f(`${host(at, 'api')}/version1/messaging`, {
    method: 'POST',
    headers: { apiKey: at.apiKey, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const j = (await r.json().catch(() => null)) as { SMSMessageData?: { Recipients?: { number: string; status: string; statusCode: number }[] } } | null;
  const rec = j?.SMSMessageData?.Recipients ?? [];
  return list.map((p) => {
    const hit = rec.find((x) => x.number === p);
    // 100 processed, 101 sent, 102 queued
    return { to: p, ok: !!hit && hit.statusCode >= 100 && hit.statusCode <= 102, status: hit?.status ?? (r.ok ? 'unknown' : `http_${r.status}`) };
  });
}

/** Rings someone from Kin's number. When they answer, Africa's Talking asks /sight/voice what to say. */
export async function callOut(at: AT, to: string, f: typeof fetch = fetch): Promise<boolean> {
  const phone = normalPhone(to);
  if (!at.voiceNumber || !phone) return false;
  const r = await f(`${host(at, 'voice')}/call`, {
    method: 'POST',
    headers: { apiKey: at.apiKey, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: at.username, from: at.voiceNumber, to: phone }),
  });
  const j = (await r.json().catch(() => null)) as { entries?: { status?: string }[]; errorMessage?: string } | null;
  return r.ok && (j?.entries ?? []).some((e) => e.status === 'Queued');
}

/** Escapes text for the voice XML Africa's Talking reads out. */
export const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
