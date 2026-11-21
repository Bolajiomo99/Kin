import * as SecureStore from 'expo-secure-store';

// The Claude key lives only in the phone's secure storage (Android Keystore). It never goes to our server.
const KEY = 'kin.claudeKey';

export async function saveKey(k: string) {
  await SecureStore.setItemAsync(KEY, k.trim(), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}

export const getKey = () => SecureStore.getItemAsync(KEY);
export const clearKey = () => SecureStore.deleteItemAsync(KEY);

export function looksLikeKey(k: string) {
  return /^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k.trim());
}

export function maskKey(k: string) {
  const t = k.trim();
  return t.length < 12 ? '••••' : `${t.slice(0, 7)}••••${t.slice(-4)}`;
}

export type KeyCheck = 'ok' | 'invalid' | 'offline' | 'error';

/** Ask the API if the key works. Listing models is free. */
export async function checkKey(k: string): Promise<KeyCheck> {
  try {
    const r = await fetch('https://api.anthropic.com/v1/models?limit=1', {
      headers: { 'x-api-key': k.trim(), 'anthropic-version': '2023-06-01' },
    });
    if (r.ok) return 'ok';
    if (r.status === 401 || r.status === 403) return 'invalid';
    return 'error';
  } catch {
    return 'offline';
  }
}
