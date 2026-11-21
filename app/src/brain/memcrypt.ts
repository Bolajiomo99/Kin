import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { bytesToHex, hexToBytes } from '@noble/ciphers/utils.js';

// Memories are sealed with XChaCha20-Poly1305 before they touch storage.
// Randomness is passed in so this file stays pure (expo-crypto on the phone, node:crypto in tests).

const enc = new TextEncoder();
const dec = new TextDecoder();

export function seal(key: Uint8Array, nonce: Uint8Array, text: string): string {
  if (key.length !== 32 || nonce.length !== 24) throw new Error('bad key or nonce');
  const box = xchacha20poly1305(key, nonce).encrypt(enc.encode(text));
  return `v1.${bytesToHex(nonce)}.${bytesToHex(box)}`;
}

export function open(key: Uint8Array, sealed: string): string {
  const [v, n, b] = sealed.split('.');
  if (v !== 'v1' || !n || !b) throw new Error('unknown format');
  return dec.decode(xchacha20poly1305(key, hexToBytes(n)).decrypt(hexToBytes(b)));
}

export type Memory = { id: string; text: string; kind: 'fact' | 'preference' | 'person' | 'date' | 'routine'; createdAt: number; lastUsed: number };

const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2);

/** Simple keyword match, newest and most used first. Good enough for a pocket fox. */
export function search(mems: Memory[], query: string, limit = 8): Memory[] {
  const q = new Set(words(query));
  if (q.size === 0) return [...mems].sort((a, b) => b.lastUsed - a.lastUsed).slice(0, limit);
  return mems
    .map((m) => ({ m, score: words(m.text).filter((w) => q.has(w)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.m.lastUsed - a.m.lastUsed)
    .slice(0, limit)
    .map((x) => x.m);
}

/** Forget things not used for `days` days. 0 means keep forever. */
export function forgetOld(mems: Memory[], days: number, now: number): Memory[] {
  if (!days) return mems;
  const cut = now - days * 86_400_000;
  return mems.filter((m) => m.lastUsed >= cut);
}
