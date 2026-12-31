import { APPLE_ROOT, type AppleConfig } from './apple.ts';

// Everything the server needs comes from environment variables (set them in Railway).

export type Config = {
  port: number;
  publicUrl: string; // e.g. https://kin-api.up.railway.app
  jwtSecret: string;
  encryptionKey: string; // 64 hex chars
  databaseUrl: string | null;
  google: { clientId: string; clientSecret: string } | null;
  appScheme: string;
  credits: {
    anthropicKey: string | null; // the owner's key, used for people paying with credits
    model: string;
    markup: number; // what we charge = Anthropic's price x markup
    ngnPerUsd: number;
    paystackSecret: string | null;
    /** Currencies Paystack may charge in for this account. Naira always; add USD etc. once Paystack switches them on. */
    paystackCurrencies: string[];
    play: { packageName: string; serviceAccount: { client_email: string; private_key: string } } | null;
    /** App Store purchases from the iPhone app. Needs no key: Apple signs each purchase. */
    apple?: AppleConfig | null;
  };
  sight: SightConfig;
};

/** Kin Sight's outside services. Each one is optional: a feature whose keys are missing says so instead of failing. */
export type SightConfig = {
  /** Africa's Talking: SOS texts, the USSD menu and the phone line. */
  at: { username: string; apiKey: string; senderId: string | null; ussdCode: string | null; voiceNumber: string | null } | null;
  /** Google Maps Platform key for walking directions, places and street addresses. */
  mapsKey: string | null;
  /** Smile ID face check before money. */
  smile: { partnerId: string; apiKey: string; env: 'sandbox' | 'production' } | null;
  picovoiceKey: string | null;
  /** Spitch: Kin's voice in Yorùbá, Igbo and Hausa. */
  spitchKey: string | null;
  volunteer: { phone: string | null; link: string | null };
  /** What a Kin Sight answer costs compared with Kin, e.g. 0.25 for a quarter of the price. */
  priceFactor: number;
  /** Most a person can send in a day, in naira. */
  dailyLimitNgn: number;
  /** Most a new person can receive on the first day, in naira. */
  newPayeeLimitNgn: number;
  /** Whether Kin Sight may send money to other people. Buying credits doesn't depend on this. */
  sendMoney: boolean;
  /** When set, the USSD and voice callbacks must carry ?k=<this>, so nobody else can call them. */
  callbackKey: string | null;
  /** Mono: read-only view of the person's own bank account for money care (never moves money). */
  mono: { secret: string; publicKey: string | null } | null;
  /** Jooble job search API key, for the job helper. */
  joobleKey: string | null;
};

export function loadConfig(env = process.env): Config {
  const need = (k: string) => {
    const v = env[k];
    if (!v) throw new Error(`Missing ${k}`);
    return v;
  };
  const jwtSecret = need('JWT_SECRET');
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET should be at least 32 characters');
  const encryptionKey = need('ENCRYPTION_KEY');
  if (!/^[0-9a-f]{64}$/i.test(encryptionKey)) throw new Error('ENCRYPTION_KEY must be 64 hex characters (openssl rand -hex 32)');
  return {
    port: Number(env.PORT ?? 8080),
    publicUrl: (env.PUBLIC_URL ?? `http://localhost:${env.PORT ?? 8080}`).replace(/\/$/, ''),
    jwtSecret,
    encryptionKey,
    databaseUrl: env.DATABASE_URL ?? null,
    google: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null,
    appScheme: env.APP_SCHEME ?? 'kin',
    credits: {
      anthropicKey: env.ANTHROPIC_API_KEY || null,
      model: env.CREDIT_MODEL || 'claude-sonnet-5-5',
      markup: positive(env.CREDIT_MARKUP, 3),
      ngnPerUsd: positive(env.NGN_PER_USD, 1600),
      paystackSecret: env.PAYSTACK_SECRET_KEY?.trim() || null,
      paystackCurrencies: currencyList(env.PAYSTACK_CURRENCIES),
      play: playAccount(env),
      apple: env.APPLE_BUNDLE_ID === 'off' ? null : { bundleId: env.APPLE_BUNDLE_ID || 'com.bolaji.kin', root: APPLE_ROOT },
    },
    sight: sightConfig(env),
  };
}

export function sightConfig(env: NodeJS.ProcessEnv = {}): SightConfig {
  const smileEnv = env.SMILE_ENV === 'production' ? 'production' : 'sandbox';
  return {
    at: env.AT_USERNAME && env.AT_API_KEY
      ? { username: env.AT_USERNAME, apiKey: env.AT_API_KEY, senderId: env.AT_SENDER_ID || null, ussdCode: env.AT_USSD_CODE || null, voiceNumber: env.AT_VOICE_NUMBER || null }
      : null,
    mapsKey: env.GOOGLE_MAPS_KEY || null,
    smile: env.SMILE_PARTNER_ID && env.SMILE_API_KEY ? { partnerId: env.SMILE_PARTNER_ID, apiKey: env.SMILE_API_KEY, env: smileEnv } : null,
    picovoiceKey: env.PICOVOICE_ACCESS_KEY || null,
    spitchKey: env.SPITCH_API_KEY || null,
    volunteer: { phone: env.VOLUNTEER_PHONE || null, link: env.VOLUNTEER_LINK || null },
    priceFactor: Math.min(1, positive(env.SIGHT_PRICE_FACTOR, 0.25)),
    dailyLimitNgn: positive(env.SIGHT_DAILY_LIMIT_NGN, 50_000),
    newPayeeLimitNgn: positive(env.SIGHT_NEW_PAYEE_LIMIT_NGN, 10_000),
    // With a live Paystack key, sends move real money, so they stay off until SIGHT_MONEY=on.
    sendMoney: env.SIGHT_MONEY ? env.SIGHT_MONEY.trim().toLowerCase() === 'on' : ['off', 'test'].includes(paystackMode(env.PAYSTACK_SECRET_KEY)),
    callbackKey: env.SIGHT_CALLBACK_KEY || null,
    mono: env.MONO_SECRET_KEY ? { secret: env.MONO_SECRET_KEY, publicKey: env.MONO_PUBLIC_KEY || null } : null,
    joobleKey: env.JOOBLE_API_KEY || null,
  };
}

/** Which Kin Sight services have their keys, for the start-up log. Names only, never a key. */
export function sightServices(s: SightConfig): string {
  const list: [string, boolean][] = [
    ['texts', !!s.at],
    ['USSD', !!s.at?.ussdCode],
    ['phone line', !!s.at?.voiceNumber],
    ['Google Maps', !!s.mapsKey],
    [`face check${s.smile ? ` (${s.smile.env})` : ''}`, !!s.smile],
    ['voice check', !!s.picovoiceKey],
    ['Nigerian voices', !!s.spitchKey],
    ['bank linking', !!s.mono],
    ['jobs in Nigeria', !!s.joobleKey],
    ['volunteers', !!(s.volunteer.phone || s.volunteer.link)],
    ['callback key', !!s.callbackKey],
  ];
  const names = (on: boolean) => list.filter((x) => x[1] === on).map((x) => x[0]).join(', ') || 'none';
  return `Kin Sight services on: ${names(true)}. Waiting for a key: ${names(false)}.`;
}

/** Which kind of Paystack key is set. Safe to log, unlike the key. */
export function paystackMode(key: string | null | undefined): 'off' | 'test' | 'live' | 'not a secret key' {
  const k = key?.trim();
  if (!k) return 'off';
  return k.startsWith('sk_test_') ? 'test' : k.startsWith('sk_live_') ? 'live' : 'not a secret key';
}

function currencyList(v: string | undefined): string[] {
  const list = (v ?? 'NGN').toUpperCase().split(/[\s,]+/).filter((c) => /^[A-Z]{3}$/.test(c));
  return [...new Set(['NGN', ...list])];
}

function positive(v: string | undefined, fallback: number) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function playAccount(env: NodeJS.ProcessEnv): Config['credits']['play'] {
  if (!env.PLAY_SERVICE_ACCOUNT) return null;
  try {
    const sa = JSON.parse(env.PLAY_SERVICE_ACCOUNT) as { client_email?: string; private_key?: string };
    if (!sa.client_email || !sa.private_key) return null;
    return { packageName: env.PLAY_PACKAGE || 'com.bolaji.kin', serviceAccount: { client_email: sa.client_email, private_key: sa.private_key } };
  } catch {
    throw new Error('PLAY_SERVICE_ACCOUNT must be the JSON key file of a Google service account');
  }
}
