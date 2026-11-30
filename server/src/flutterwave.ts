import { createHmac, timingSafeEqual } from 'node:crypto';

// Flutterwave (v3 API): a second way to pay, next to Paystack.
// Amounts sent to and read from Flutterwave are in whole currency units (naira, not kobo).

export type Flutterwave = { secret: string; f: typeof fetch };

const BASE = 'https://api.flutterwave.com/v3';

/** One call to Flutterwave. `ok` only when both HTTP and Flutterwave's own status say success. */
export async function fw<T>(p: Flutterwave, path: string, body?: unknown): Promise<{ ok: boolean; data: T | null; message: string }> {
  const r = await p.f(`${BASE}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${p.secret}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = (await r.json().catch(() => null)) as { status?: string; message?: string; data?: T } | null;
  return { ok: r.ok && j?.status === 'success', data: j?.data ?? null, message: j?.message ?? `http_${r.status}` };
}

export type Checkout = {
  txRef: string;
  amount: number;
  currency: string;
  email: string;
  name?: string;
  redirectUrl: string;
  title: string;
  /** Flutterwave's payment_options, e.g. "card" or "card,banktransfer,ussd". */
  options?: string;
  meta?: Record<string, string | number>;
};

/** Starts a Flutterwave Standard checkout page and gives back its link. */
export async function checkoutLink(p: Flutterwave, c: Checkout): Promise<string | null> {
  const r = await fw<{ link?: string }>(p, '/payments', {
    tx_ref: c.txRef,
    amount: c.amount,
    currency: c.currency,
    redirect_url: c.redirectUrl,
    customer: { email: c.email, ...(c.name ? { name: c.name } : {}) },
    payment_options: c.options ?? 'card,banktransfer,ussd',
    customizations: { title: c.title, logo: 'https://kinmi.me/assets/icon-192.png' },
    meta: c.meta ?? {},
  });
  return r.ok ? r.data?.link ?? null : null;
}

export type FwTransaction = {
  id?: number;
  tx_ref?: string;
  status?: string; // successful, pending, failed
  amount?: number;
  charged_amount?: number;
  currency?: string;
  customer?: { email?: string };
  card?: { token?: string };
};

/** What Flutterwave says about a payment, looked up by our own reference. Never trust the redirect's status. */
export async function verifyByRef(p: Flutterwave, txRef: string): Promise<{ ok: boolean; tx: FwTransaction | null }> {
  const r = await fw<FwTransaction>(p, `/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`);
  return { ok: r.ok, tx: r.data };
}

/**
 * Checks a webhook really came from Flutterwave. The dashboard's "secret hash" comes back either
 * as-is in `verif-hash`, or as an HMAC-SHA256 of the body in `flutterwave-signature`.
 */
export function flutterwaveSignatureOk(raw: Buffer, headers: Record<string, string | string[] | undefined>, secretHash: string): boolean {
  const same = (a: string, b: string) => {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
  };
  const plain = headers['verif-hash'];
  if (typeof plain === 'string' && plain && same(plain, secretHash)) return true;
  const signed = headers['flutterwave-signature'];
  if (typeof signed === 'string' && signed) return same(signed, createHmac('sha256', secretHash).update(raw).digest('base64'));
  return false;
}
