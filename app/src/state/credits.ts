import { create } from 'zustand';
import * as WebBrowser from 'expo-web-browser';
import { api, hasSession } from '@/lib/api';
import { isPlayBuild } from '@/lib/flavor';
import { buyWithPlay, playPrices } from '@/lib/playBilling';
import { priceCurrency } from '@/lib/money';

// Kin credits: bought from us, spent on Claude answers for people without their own key.

export type Money = { currency: string; amount: number };
/**
 * `price` is what the person actually pays (Paystack or Flutterwave charges in naira unless the owner has
 * switched on their currency). `local` is the same price in their own currency, for reference,
 * when the two differ. `playPrice` is Google Play's own price text, already in their currency.
 */
export type Pack = { id: string; naira: number; credits: number; playProduct: string; price?: Money; local?: Money | null; playPrice?: string };
export type Via = 'paystack' | 'flutterwave';
type Info = { balance: number; packs: Pack[]; ready: boolean; paystack: boolean; flutterwave: boolean; via?: Via; play: boolean; currency?: string };

type Credits = Info & {
  loaded: boolean;
  buying: string | null;
  /** Which payment service the person picked on the website builds (Flutterwave or Paystack). */
  payWith: Via | null;
  setPayWith: (v: Via) => void;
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
  flutterwave: false,
  payWith: null,
  play: false,
  loaded: false,
  buying: null,
  refresh: async () => {
    if (!hasSession()) return set({ loaded: true, balance: 0 });
    try {
      const want = get().payWith;
      const info = await api<Info>(`/credits?currency=${encodeURIComponent(priceCurrency())}${want ? `&via=${want}` : ''}`);
      // On the Play build, Google shows the price in the person's own currency; ask it for the text.
      if (isPlayBuild()) {
        const prices = await playPrices(info.packs.map((p) => p.playProduct)).catch(() => ({}) as Record<string, string>);
        info.packs = info.packs.map((p) => ({ ...p, playPrice: prices[p.playProduct] }));
      }
      set({ ...info, payWith: info.via ?? want, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },
  setBalance: (balance) => set({ balance }),
  setPayWith: (payWith) => {
    set({ payWith });
    get().refresh();
  },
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
      const via: Via = get().payWith ?? (get().paystack ? 'paystack' : 'flutterwave');
      const { url, reference } = await api<{ url: string; reference: string }>(`/credits/${via}/start`, { body: { pack: pack.id, currency: priceCurrency() } });
      await WebBrowser.openAuthSessionAsync(url, 'kin://credits');
      // Whatever happened in the browser, ask the server what Paystack or Flutterwave says.
      const r = await api<{ result: string; balance: number }>(`/credits/${via}/check?reference=${encodeURIComponent(reference)}`);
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
