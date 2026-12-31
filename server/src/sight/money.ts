// Sending money by voice, through Paystack.
//
// 1. Kin checks the account with the bank and reads the real name back ("Ngozi Okafor at Access Bank").
// 2. The person proves it's them on the phone (fingerprint, passkey, tap rhythm or face).
// 3. The person pays Kin the amount plus fees: the first time on Paystack's card page, after that
//    with the card Paystack saved, so no screen is needed.
// 4. Once Paystack confirms the charge, Kin sends the money on with a Paystack transfer.
//
// 5. If the bank turns the transfer down, or it can't go within two hours, everything the person
//    paid goes back to their card, fees too.
//
// Every send has one reference. It is stored before anything is charged, so a retry, a dropped
// network or a double tap can never charge or send twice.
import { randomUUID } from 'node:crypto';
import type { Store, SightSend } from '../store.ts';

export type Paystack = { secret: string; f: typeof fetch };

type PsReply<T> = { status?: boolean; message?: string; data?: T };

async function ps<T>(p: Paystack, path: string, body?: unknown): Promise<{ ok: boolean; data: T | null; message: string }> {
  const r = await p.f(`https://api.paystack.co${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${p.secret}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = (await r.json().catch(() => null)) as PsReply<T> | null;
  return { ok: r.ok && !!j?.status, data: j?.data ?? null, message: j?.message ?? `http_${r.status}` };
}

export type Bank = { name: string; code: string };

let banks: { at: number; list: Bank[] } | null = null;
export async function listBanks(p: Paystack): Promise<Bank[]> {
  if (banks && Date.now() - banks.at < 24 * 3600_000) return banks.list;
  const r = await ps<{ name: string; code: string; active?: boolean }[]>(p, '/bank?country=nigeria&perPage=200');
  if (!r.ok || !r.data) throw new Error('banks_unavailable');
  const list = r.data.filter((b) => b.active !== false).map((b) => ({ name: b.name, code: b.code }));
  banks = { at: Date.now(), list };
  return list;
}

/** The account holder's name, as the bank has it. */
export async function resolveAccount(p: Paystack, bankCode: string, account: string): Promise<string | null> {
  if (!/^\d{10}$/.test(account) || !/^[0-9A-Za-z]{3,10}$/.test(bankCode)) return null;
  const r = await ps<{ account_name?: string }>(p, `/bank/resolve?account_number=${account}&bank_code=${encodeURIComponent(bankCode)}`);
  return r.ok ? r.data?.account_name ?? null : null;
}

/** Paystack's fees, passed on as they are. Card: 1.5% plus ₦100 above ₦2,500, at most ₦2,000. Transfer: ₦10 to ₦50. */
export function feesFor(amountNgn: number): { card: number; transfer: number; total: number } {
  const transfer = amountNgn <= 5000 ? 10 : amountNgn <= 50_000 ? 25 : 50;
  const base = amountNgn + transfer;
  // The card fee is charged on what we charge, fee included.
  let charge = Math.ceil((base + (base >= 2400 ? 100 : 0)) / (1 - 0.015));
  if (charge - base > 2000) charge = base + 2000;
  const card = charge - base;
  return { card, transfer, total: charge };
}

export type LimitCheck = { ok: true } | { ok: false; reason: 'daily_limit' | 'new_payee_limit'; most: number };

export async function checkLimits(store: Store, userId: string, payee: string, amountNgn: number, limits: { daily: number; newPayee: number }, payees: string[], now = new Date()): Promise<LimitCheck> {
  const since = new Date(now.getTime() - 24 * 3600_000);
  const recent = await store.sendsSince(userId, since);
  const spent = recent.reduce((s, x) => s + x.amountNgn, 0);
  if (spent + amountNgn > limits.daily) return { ok: false, reason: 'daily_limit', most: Math.max(0, limits.daily - spent) };
  if (!payees.includes(payee)) {
    const toThem = recent.filter((x) => x.payee === payee).reduce((s, x) => s + x.amountNgn, 0);
    if (toThem + amountNgn > limits.newPayee) return { ok: false, reason: 'new_payee_limit', most: Math.max(0, limits.newPayee - toThem) };
  }
  return { ok: true };
}

export const newRef = () => `sight_${randomUUID()}`;

/** Starts the card page for someone with no saved card yet. */
export async function cardPage(p: Paystack, email: string, send: SightSend, totalNgn: number, callbackUrl: string): Promise<string | null> {
  const r = await ps<{ authorization_url?: string }>(p, '/transaction/initialize', {
    email,
    amount: totalNgn * 100,
    currency: 'NGN',
    reference: send.ref,
    channels: ['card'],
    callback_url: callbackUrl,
    metadata: { sight_ref: send.ref, user_id: send.userId, amount_ngn: send.amountNgn },
  });
  return r.ok ? r.data?.authorization_url ?? null : null;
}

/** Charges the saved card. */
export async function chargeSaved(p: Paystack, email: string, authorization: string, send: SightSend, totalNgn: number) {
  return ps<{ status?: string; gateway_response?: string }>(p, '/transaction/charge_authorization', {
    email,
    amount: totalNgn * 100,
    authorization_code: authorization,
    reference: send.ref,
    metadata: { sight_ref: send.ref, user_id: send.userId, amount_ngn: send.amountNgn },
  });
}

export type Verified = { paid: boolean; pending: boolean; amountKobo: number; authorization: string | null; reusable: boolean };

export async function verifyCharge(p: Paystack, ref: string): Promise<Verified> {
  const r = await ps<{ status?: string; amount?: number; authorization?: { authorization_code?: string; reusable?: boolean } }>(p, `/transaction/verify/${encodeURIComponent(ref)}`);
  const s = r.data?.status;
  return {
    paid: r.ok && s === 'success',
    pending: s === 'ongoing' || s === 'pending' || s === 'abandoned' || s === 'processing',
    amountKobo: Number(r.data?.amount ?? 0),
    authorization: r.data?.authorization?.authorization_code ?? null,
    reusable: !!r.data?.authorization?.reusable,
  };
}

/** Sends the money on. Uses the send's reference, so Paystack itself refuses a second transfer. */
export async function transfer(p: Paystack, send: SightSend): Promise<{ ok: boolean; status: string; message: string }> {
  const [bankCode, account] = send.payee.split(':');
  const rec = await ps<{ recipient_code?: string }>(p, '/transferrecipient', { type: 'nuban', name: send.payeeName, account_number: account, bank_code: bankCode, currency: 'NGN' });
  if (!rec.ok || !rec.data?.recipient_code) return { ok: false, status: 'failed', message: rec.message };
  const t = await ps<{ status?: string }>(p, '/transfer', {
    source: 'balance',
    amount: send.amountNgn * 100,
    recipient: rec.data.recipient_code,
    reason: 'Sent with Kin Sight',
    reference: send.ref,
  });
  // "success" or "pending" both mean it's on its way; "otp" means OTP for transfers is still on in Paystack.
  const status = t.data?.status ?? 'failed';
  return { ok: t.ok && (status === 'success' || status === 'pending'), status, message: t.message };
}

export type TransferState = 'success' | 'pending' | 'otp' | 'failed' | 'none' | 'unknown';

/** Where a transfer stands at Paystack. "none" means it was never made; "unknown" means we could not find out. */
export async function transferState(p: Paystack, ref: string): Promise<TransferState> {
  const r = await p.f(`https://api.paystack.co/transfer/verify/${encodeURIComponent(ref)}`, { headers: { Authorization: `Bearer ${p.secret}` } });
  const j = (await r.json().catch(() => null)) as PsReply<{ status?: string }> | null;
  // Only Paystack saying "no such transfer" counts as none. Any other trouble must not look like it.
  if (r.status === 404 || (r.status === 400 && /not found/i.test(j?.message ?? ''))) return 'none';
  const status = r.ok && j?.status ? j.data?.status : undefined;
  if (status === 'success' || status === 'otp') return status;
  if (status === 'failed' || status === 'reversed' || status === 'abandoned' || status === 'rejected' || status === 'blocked') return 'failed';
  return status ? 'pending' : 'unknown';
}

/** Gives back everything that was paid. The send's reference makes Paystack refuse a second refund (409). */
export async function refund(p: Paystack, ref: string): Promise<{ ok: boolean; done: boolean; message: string }> {
  const r = await p.f('https://api.paystack.co/refund', {
    method: 'POST',
    headers: { Authorization: `Bearer ${p.secret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ transaction: ref, reference: ref, customer_note: 'Kin could not deliver your money, so here it is back.' }),
  });
  const j = (await r.json().catch(() => null)) as PsReply<{ status?: string }> | null;
  if (r.status === 409) return { ok: true, done: false, message: 'already_asked' };
  return { ok: r.ok && !!j?.status, done: j?.data?.status === 'processed', message: j?.message ?? `http_${r.status}` };
}
