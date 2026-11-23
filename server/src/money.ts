// Credit prices in other currencies. Packs are priced in naira; everything else is converted
// with a daily exchange rate. Paystack can only charge in the currencies switched on for the
// owner's account (naira by default), so we tell the app both what it will charge and roughly
// what that is in the buyer's own money.

export type Money = { currency: string; amount: number };
type Fetch = typeof fetch;

// Currencies with no minor unit: amounts are whole numbers.
const WHOLE = new Set(['JPY', 'KRW', 'XOF', 'XAF', 'UGX', 'RWF', 'VND', 'CLP', 'IDR']);

// Rough rates (units of each currency for ₦1), used only if the rate service can't be reached.
// Prices shown from these are labelled "about" like all converted prices.
const FALLBACK: Record<string, number> = {
  NGN: 1,
  USD: 0.00062,
  EUR: 0.00054,
  GBP: 0.00047,
  CNY: 0.0045,
  SAR: 0.0023,
  AED: 0.0023,
  EGP: 0.031,
  GHS: 0.0093,
  KES: 0.08,
  ZAR: 0.011,
  XOF: 0.35,
  CAD: 0.00087,
  AUD: 0.00095,
  INR: 0.053,
  JPY: 0.095,
  BRL: 0.0034,
  TRY: 0.022,
};

export const isCurrency = (c: unknown): c is string => typeof c === 'string' && /^[A-Z]{3}$/.test(c);

/** Rounds a converted price the way people expect to see it in that currency. */
export function roundFor(currency: string, amount: number): number {
  if (WHOLE.has(currency)) return Math.max(1, Math.ceil(amount));
  return Math.max(0.01, Math.ceil(amount * 100) / 100);
}

/** Smallest unit Paystack expects (kobo, cents, pesewas). */
export const subunits = (m: Money) => Math.round(m.amount * (WHOLE.has(m.currency) ? 1 : 100));

export type Rates = { get: () => Promise<{ rates: Record<string, number>; live: boolean }> };

/** Daily rates from open.er-api.com (free, no key), kept for six hours. */
export function rateSource(fetchImpl: Fetch, now = () => Date.now()): Rates {
  let cache: { rates: Record<string, number>; at: number } | null = null;
  return {
    async get() {
      if (cache && now() - cache.at < 6 * 3600_000) return { rates: cache.rates, live: true };
      try {
        const r = await fetchImpl('https://open.er-api.com/v6/latest/NGN', { signal: AbortSignal.timeout(4000) });
        const j = (await r.json()) as { result?: string; rates?: Record<string, number> };
        if (r.ok && j.result === 'success' && j.rates?.USD) {
          cache = { rates: j.rates, at: now() };
          return { rates: j.rates, live: true };
        }
      } catch {}
      return { rates: cache?.rates ?? FALLBACK, live: !!cache };
    },
  };
}

const convert = (naira: number, currency: string, rates: Record<string, number>): Money | null =>
  rates[currency] ? { currency, amount: roundFor(currency, naira * rates[currency]) } : null;

/**
 * The price of a naira amount for someone who uses `wanted`.
 * `charge`: what Paystack will actually take. Their own currency when it is switched on for the
 * account; otherwise US dollars for people outside Nigeria if dollars are on; otherwise naira.
 * `local`: the same price in `wanted`, shown as a guide, when it differs from the charge.
 */
export function priceFor(naira: number, wanted: string, enabled: string[], rates: Record<string, number>): { charge: Money; local: Money | null } {
  const naira_ = { currency: 'NGN', amount: naira };
  if (wanted === 'NGN') return { charge: naira_, local: null };
  const local = convert(naira, wanted, rates);
  if (!local) return { charge: naira_, local: null };
  if (enabled.includes(wanted)) return { charge: local, local: null };
  const usd = enabled.includes('USD') ? convert(naira, 'USD', rates) : null;
  return { charge: usd ?? naira_, local };
}
