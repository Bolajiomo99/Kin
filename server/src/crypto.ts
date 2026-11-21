import { createCipheriv, createDecipheriv, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

// Passwords: scrypt with a random salt.
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 32, SCRYPT);
  return `s1$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [v, s, k] = stored.split('$');
  if (v !== 's1' || !s || !k) return false;
  const want = Buffer.from(k, 'base64url');
  const got = await scrypt(pw, Buffer.from(s, 'base64url'), want.length, SCRYPT);
  return timingSafeEqual(want, got);
}

// Sessions: a small signed token (HS256 JWT) so we don't need a sessions table.
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function signToken(payload: Record<string, unknown>, secret: string, ttlSec: number, now = Date.now()): string {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ ...payload, iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + ttlSec })}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}

export function verifyToken<T = Record<string, unknown>>(token: string, secret: string, now = Date.now()): (T & { exp: number }) | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const want = createHmac('sha256', secret).update(`${parts[0]}.${parts[1]}`).digest();
  const got = Buffer.from(parts[2], 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const head = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
    if (head.alg !== 'HS256') return null;
    const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    if (typeof p.exp !== 'number' || p.exp * 1000 < now) return null;
    return p;
  } catch {
    return null;
  }
}

// Google refresh tokens are sealed with AES-256-GCM before they go in the database.
export function seal(plain: string, keyHex: string): string {
  const key = Buffer.from(keyHex, 'hex');
  if (key.length !== 32) throw new Error('ENCRYPTION_KEY must be 32 bytes of hex');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `g1.${iv.toString('base64url')}.${c.getAuthTag().toString('base64url')}.${data.toString('base64url')}`;
}

export function unseal(sealed: string, keyHex: string): string {
  const [v, iv, tag, data] = sealed.split('.');
  if (v !== 'g1') throw new Error('unknown format');
  const d = createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
}
