import { create } from 'zustand';
import * as WebBrowser from 'expo-web-browser';
import { api, hasSession } from '@/lib/api';
import { isPlayBuild } from '@/lib/flavor';
import { buyWithPlay, playPrices } from '@/lib/playBilling';
import { priceCurrency } from '@/lib/money';

// Kin credits: bought from us, spent on Claude answers for people without their own key.

export type Money = { currency: string; amount: number };
/**
 * `price` is what the person actually pays (Paystack charges in naira unless the owner has
 * switched on their currency). `local` is the same price in their own currency, for reference,
 * when the two differ. `playPrice` is Google Play's own price text, already in their currency.
 */
export type Pack = { id: string; naira: number; credits: number; playProduct: string; price?: Money; local?: Money | null; playPrice?: string };
type Info = { balance: number; packs: Pack[]; ready: boolean; paystack: boolean; play: boolean; currency?: string };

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
      const info = await api<Info>(`/credits?currency=${encodeURIComponent(priceCurrency())}`);
      // On the Play build, Google shows the price in the person's own currency; ask it for the text.
      if (isPlayBuild()) {
        const prices = await playPrices(info.packs.map((p) => p.playProduct)).catch(() => ({}) as Record<string, string>);
        info.packs = info.packs.map((p) => ({ ...p, playPrice: prices[p.playProduct] }));
      }
      set({ ...info, loaded: true });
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
      const { url, reference } = await api<{ url: string; reference: string }>('/credits/paystack/start', { body: { pack: pack.id, currency: priceCurrency() } });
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
