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
  };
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
      paystackSecret: env.PAYSTACK_SECRET_KEY || null,
      paystackCurrencies: currencyList(env.PAYSTACK_CURRENCIES),
      play: playAccount(env),
    },
  };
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
