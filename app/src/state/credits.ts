import { create } from 'zustand';
import * as WebBrowser from 'expo-web-browser';
import { api, hasSession } from '@/lib/api';
import { isPlayBuild } from '@/lib/flavor';
import { buyWithPlay } from '@/lib/playBilling';

// Kin credits: bought from us, spent on Claude answers for people without their own key.

export type Pack = { id: string; naira: number; credits: number; playProduct: string };
type Info = { balance: number; packs: Pack[]; ready: boolean; paystack: boolean; play: boolean };

type Credits = Info & {
  loaded: boolean;
  buying: string | null;
  refresh: () => Promise<void>;
  setBalance: (n: number) => void;
  /** Resolves true when credits were added. */
  buy: (pack: Pack) => Promise<boolean>;
  canAsk: () => boolean;
};

export const MIN_CREDITS = 5;

export const useCredits = create<Credits>()((set, get) => ({
  balance: 0,
  packs: [],
  ready: false,
  paystack: false,
  play: false,
  loaded: false,
  buying: null,
  refresh: async () => {
    if (!hasSession()) return set({ loaded: true, balance: 0 });
    try {
      set({ ...(await api<Info>('/credits')), loaded: true });
    } catch {
      set({ loaded: true });
    }
  },
  setBalance: (balance) => set({ balance }),
  buy: async (pack) => {
    if (get().buying) return false;
    set({ buying: pack.id });
    try {
      if (isPlayBuild()) {
        const balance = await buyWithPlay(pack.playProduct);
        if (balance === null) return false;
        set({ balance });
        return true;
      }
      const { url, reference } = await api<{ url: string; reference: string }>('/credits/paystack/start', { body: { pack: pack.id } });
      await WebBrowser.openAuthSessionAsync(url, 'kin://credits');
      // Whatever happened in the browser, ask the server what Paystack says.
      const r = await api<{ result: string; balance: number }>(`/credits/paystack/check?reference=${encodeURIComponent(reference)}`);
      set({ balance: r.balance });
      return r.result === 'ok';
    } catch {
      return false;
    } finally {
      set({ buying: null });
    }
  },
  canAsk: () => hasSession() && get().ready && get().balance >= MIN_CREDITS,
}));
