// Everything the server needs comes from environment variables (set them in Railway).

export type Config = {
  port: number;
  publicUrl: string; // e.g. https://kin-api.up.railway.app
  jwtSecret: string;
  encryptionKey: string; // 64 hex chars
  databaseUrl: string | null;
  google: { clientId: string; clientSecret: string } | null;
  appScheme: string;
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
  };
}
