import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as WebBrowser from 'expo-web-browser';
import { api, ApiError, hasSession } from '@/lib/api';
import { kinStorage } from '@/lib/persist';

// Gmail and Calendar go through Google sign-in on Kin's server. The app only ever holds a short-lived access token.

type GoogleState = { email: string | null; linked: boolean; set: (p: Partial<{ email: string | null; linked: boolean }>) => void };

export const useGoogle = create<GoogleState>()(
  persist((set) => ({ email: null, linked: false, set: (p) => set(p) }), { name: 'kin.google', storage: kinStorage, partialize: ({ email, linked }) => ({ email, linked }) }),
);

let cached: { token: string; until: number } | null = null;

export async function linkGoogle(): Promise<'ok' | 'cancelled' | 'need_account' | 'error'> {
  if (!hasSession()) return 'need_account';
  try {
    const { url } = await api<{ url: string }>('/oauth/google/link', { method: 'POST' });
    const res = await WebBrowser.openAuthSessionAsync(url, 'kin://oauth');
    if (res.type !== 'success') return 'cancelled';
    if (!/ok=1/.test(res.url)) return 'error';
    cached = null;
    const me = await api<{ google: { email: string | null } | null }>('/me');
    useGoogle.getState().set({ linked: !!me.google, email: me.google?.email ?? null });
    return me.google ? 'ok' : 'error';
  } catch {
    return 'error';
  }
}

export async function unlinkGoogle() {
  cached = null;
  await api('/oauth/google', { method: 'DELETE' }).catch(() => {});
  useGoogle.getState().set({ linked: false, email: null });
}

export async function googleToken(): Promise<string> {
  if (cached && cached.until > Date.now() + 60_000) return cached.token;
  try {
    const r = await api<{ access_token: string; expires_in: number }>('/oauth/google/token', { method: 'POST' });
    cached = { token: r.access_token, until: Date.now() + r.expires_in * 1000 };
    return r.access_token;
  } catch (e) {
    if (e instanceof ApiError && (e.message === 'relink' || e.message === 'not_linked')) useGoogle.getState().set({ linked: false });
    throw new Error('Google is not connected. Ask the user to connect it in Tasks > Email.');
  }
}

export async function gfetch<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = await googleToken();
  const r = await fetch(url, {
    method: init.method ?? (init.body ? 'POST' : 'GET'),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (r.status === 204) return undefined as T;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data as { error?: { message?: string } }).error?.message ?? `Google said ${r.status}`);
  return data as T;
}
