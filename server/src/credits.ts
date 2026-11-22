import { createHmac, createSign, timingSafeEqual } from 'node:crypto';

// Kin credits: people buy packs in naira, and each Claude answer costs what Anthropic charges us, times a markup.
// Balances are kept in thousandths of a credit so small answers still count. 1 credit is worth ₦1 at purchase.

export const MILLI = 1000;

export type Pack = { id: string; naira: number; credits: number; playProduct: string };

export const PACKS: Pack[] = [
  { id: 'small', naira: 1000, credits: 1000, playProduct: 'kin_credits_small' },
  { id: 'medium', naira: 2500, credits: 2750, playProduct: 'kin_credits_medium' },
  { id: 'large', naira: 5000, credits: 6000, playProduct: 'kin_credits_large' },
];

export const packById = (id: string) => PACKS.find((p) => p.id === id) ?? null;
export const packByPlayProduct = (id: string) => PACKS.find((p) => p.playProduct === id) ?? null;

// US dollars per million tokens. Unknown models are charged at the most expensive row so we never lose money.
const PRICES: Record<string, { in: number; out: number; read: number; write: number }> = {
  'claude-haiku-5-5': { in: 0.1, out: 0.5, read: 0.01, write: 0.125 },
  'claude-sonnet-5-5': { in: 2, out: 10, read: 0.1, write: 2.5 },
  'claude-opus-5-5': { in: 4, out: 20, read: 0.2, write: 5 },
};
const PRICEY = PRICES['claude-opus-5-5'];
const WEB_SEARCH_USD = 0.01;

export type Usage = {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number } | null;
};

/** What one reply cost us at Anthropic's list price, in dollars. */
export function usdCost(model: string, u: Usage): number {
  const key = Object.keys(PRICES).find((k) => model === k || model.startsWith(`${k}-`));
  const p = key ? PRICES[key] : PRICEY;
  const tokens = (u.input_tokens ?? 0) * p.in + (u.output_tokens ?? 0) * p.out + (u.cache_read_input_tokens ?? 0) * p.read + (u.cache_creation_input_tokens ?? 0) * p.write;
  return tokens / 1_000_000 + (u.server_tool_use?.web_search_requests ?? 0) * WEB_SEARCH_USD;
}

/** Thousandths of a credit to take for a reply. */
export function chargeFor(model: string, u: Usage, opts: { ngnPerUsd: number; markup: number }): number {
  return Math.max(1, Math.ceil(usdCost(model, u) * opts.ngnPerUsd * opts.markup * MILLI));
}

// ---- Paystack

export function paystackSignatureOk(raw: Buffer, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const want = Buffer.from(createHmac('sha512', secret).update(raw).digest('hex'));
  const got = Buffer.from(signature);
  return want.length === got.length && timingSafeEqual(want, got);
}

// ---- Google Play

export type ServiceAccount = { client_email: string; private_key: string };

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

/** A signed request for a Google access token, for the Play Developer API. */
export function serviceAccountAssertion(sa: ServiceAccount, now = Math.floor(Date.now() / 1000)): string {
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(
    JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  );
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(sa.private_key);
  return `${head}.${body}.${b64url(sig)}`;
}
