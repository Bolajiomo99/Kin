// Sending Kin Sight money through Flutterwave: the same steps as Paystack (read the name back,
// prove it's you, pay Kin the amount plus fees, then Kin sends it on), with Flutterwave's API.
import { checkoutLink, fw, verifyByRef, type Flutterwave } from '../flutterwave.ts';
import type { SightSend } from '../store.ts';
import type { Bank, Fees, Rail } from './money.ts';

/**
 * Flutterwave's fees, passed on as they are. Local card: 1.4%, at most ₦2,000.
 * Transfer: ₦10.75, ₦26.88 or ₦53.75 (VAT included), rounded up to whole naira.
 */
export function flutterwaveFees(amountNgn: number): Fees {
  const transfer = amountNgn <= 5000 ? 11 : amountNgn <= 50_000 ? 27 : 54;
  const base = amountNgn + transfer;
  let charge = Math.ceil(base / (1 - 0.014));
  if (charge - base > 2000) charge = base + 2000;
  return { card: charge - base, transfer, total: charge };
}

let banks: { at: number; list: Bank[] } | null = null;

export function flutterwaveRail(p: Flutterwave): Rail {
  const meta = (send: SightSend) => ({ sight_ref: send.ref, user_id: send.userId, amount_ngn: send.amountNgn });
  return {
    name: 'flutterwave',
    prefix: 'sight_fw_',
    async listBanks() {
      if (banks && Date.now() - banks.at < 24 * 3600_000) return banks.list;
      const r = await fw<{ code: string; name: string }[]>(p, '/banks/NG');
      if (!r.ok || !r.data) throw new Error('banks_unavailable');
      const list = r.data.map((b) => ({ name: b.name, code: b.code }));
      banks = { at: Date.now(), list };
      return list;
    },
    async resolveAccount(bankCode, account) {
      if (!/^\d{10}$/.test(account) || !/^[0-9A-Za-z]{3,10}$/.test(bankCode)) return null;
      const r = await fw<{ account_name?: string }>(p, '/accounts/resolve', { account_number: account, account_bank: bankCode });
      return r.ok ? r.data?.account_name ?? null : null;
    },
    fees: flutterwaveFees,
    cardPage: (email, send, total, callbackUrl) =>
      checkoutLink(p, { txRef: send.ref, amount: total, currency: 'NGN', email, redirectUrl: callbackUrl, title: 'Kin Sight', options: 'card', meta: meta(send) }),
    async chargeSaved(email, token, send, total) {
      const r = await fw<{ status?: string; processor_response?: string }>(p, '/tokenized-charges', {
        token,
        currency: 'NGN',
        country: 'NG',
        amount: total,
        email,
        tx_ref: send.ref,
        narration: 'Kin Sight',
        meta: meta(send),
      });
      return { declined: !r.ok || r.data?.status === 'failed', detail: r.data?.processor_response ?? r.message };
    },
    async verifyCharge(ref) {
      const { tx } = await verifyByRef(p, ref);
      const s = tx?.status;
      return {
        paid: s === 'successful' && tx?.tx_ref === ref && tx?.currency === 'NGN',
        pending: s === 'pending' || s === 'processing' || !tx,
        amountNgn: Number(tx?.amount ?? 0),
        token: tx?.card?.token ?? null,
      };
    },
    async transfer(send) {
      const [bankCode, account] = send.payee.split(':');
      const t = await fw<{ id?: number; status?: string }>(p, '/transfers', {
        account_bank: bankCode,
        account_number: account,
        amount: send.amountNgn,
        currency: 'NGN',
        debit_currency: 'NGN',
        narration: 'Sent with Kin Sight',
        reference: send.ref,
        beneficiary_name: send.payeeName,
      });
      // NEW or PENDING means it's on its way; Flutterwave's transfer webhook says how it ended.
      // A reference Flutterwave already has means an earlier try went through, so never send again.
      if (!t.ok && /reference/i.test(t.message) && /(exist|duplicate|already|unique)/i.test(t.message)) return { ok: true, status: 'pending', message: t.message };
      const status = (t.data?.status ?? 'failed').toLowerCase();
      return { ok: t.ok && status !== 'failed', status, message: t.message };
    },
  };
}
