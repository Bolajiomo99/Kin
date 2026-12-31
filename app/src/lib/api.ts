import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

// Talks to Kin's small server (accounts, sync, Google sign-in, credits).
// Claude calls only go through it for people paying with Kin credits instead of their own key.
export const API_URL: string = (Constants.expoConfig?.extra?.apiUrl as string) ?? 'http://localhost:8080';
const TOKEN = 'kin.session';

let token: string | null = null;
export async function loadSession() {
  token = await SecureStore.getItemAsync(TOKEN);
  return token;
}
export async function setSession(t: string | null) {
  token = t;
  if (t) await SecureStore.setItemAsync(TOKEN, t);
  else await SecureStore.deleteItemAsync(TOKEN);
}
export const hasSession = () => !!token;
export const sessionToken = () => token;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<T> {
  let r: Response;
  const stop = init.timeoutMs ? new AbortController() : null;
  const timer = stop ? setTimeout(() => stop.abort(), init.timeoutMs) : null;
  try {
    r = await fetch(API_URL + path, {
      method: init.method ?? (init.body ? 'POST' : 'GET'),
      headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: stop?.signal,
    });
  } catch {
    if (timer) clearTimeout(timer);
    throw new ApiError(0, stop?.signal.aborted ? 'slow' : 'offline');
  }
  const data = await r.json().catch(() => ({}));
  if (timer) clearTimeout(timer);
  if (!r.ok) throw new ApiError(r.status, (data as { error?: string }).error ?? 'error');
  return data as T;
}

export type Me = { id: string; email: string; name: string };

export async function signIn(email: string, password: string) {
  const r = await api<{ token: string; user: Me }>('/auth/login', { body: { email, password } });
  await setSession(r.token);
  return r.user;
}

export async function signUp(email: string, password: string, name: string) {
  const r = await api<{ token: string; user: Me }>('/auth/register', { body: { email, password, name } });
  await setSession(r.token);
  return r.user;
}

export const signOut = () => setSession(null);
