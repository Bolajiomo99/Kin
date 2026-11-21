import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { hexToBytes, bytesToHex } from '@noble/ciphers/utils.js';
import { forgetOld, open, seal, search, type Memory } from './memcrypt';
import { useSettings } from '@/state/settings';

// What Kin remembers about you. Encrypted on the phone, never synced, and you can see or delete it all.
const KEY = 'kin.memKey';
const BLOB = 'kin.memories';

let key: Uint8Array | null = null;
let cache: Memory[] | null = null;
const listeners = new Set<() => void>();

async function getKey() {
  if (key) return key;
  let hex = await SecureStore.getItemAsync(KEY);
  if (!hex) {
    hex = bytesToHex(Crypto.getRandomBytes(32));
    await SecureStore.setItemAsync(KEY, hex, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
  key = hexToBytes(hex);
  return key;
}

export async function loadMemories(): Promise<Memory[]> {
  if (cache) return cache;
  const raw = await AsyncStorage.getItem(BLOB);
  try {
    cache = raw ? (JSON.parse(open(await getKey(), raw)) as Memory[]) : [];
  } catch {
    cache = [];
  }
  const kept = forgetOld(cache, useSettings.getState().autoForgetDays ?? 0, Date.now());
  if (kept.length !== cache.length) await save(kept);
  return cache;
}

async function save(next: Memory[]) {
  cache = next;
  await AsyncStorage.setItem(BLOB, seal(await getKey(), Crypto.getRandomBytes(24), JSON.stringify(next)));
  listeners.forEach((l) => l());
}

export async function remember(text: string, kind: Memory['kind'] = 'fact') {
  const all = await loadMemories();
  const t = text.trim();
  if (!t || all.some((m) => m.text.toLowerCase() === t.toLowerCase())) return null;
  const m: Memory = { id: Crypto.randomUUID(), text: t, kind, createdAt: Date.now(), lastUsed: Date.now() };
  await save([m, ...all].slice(0, 500));
  return m;
}

export async function recall(query: string, limit?: number) {
  const all = await loadMemories();
  const found = search(all, query, limit);
  if (found.length) {
    const ids = new Set(found.map((m) => m.id));
    await save(all.map((m) => (ids.has(m.id) ? { ...m, lastUsed: Date.now() } : m)));
  }
  return found;
}

export async function forget(id: string) {
  await save((await loadMemories()).filter((m) => m.id !== id));
}

export async function forgetAll() {
  await save([]);
}

export function onMemoriesChange(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export type { Memory };
