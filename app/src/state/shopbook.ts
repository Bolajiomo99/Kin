import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Crypto from 'expo-crypto';
import { kinStorage } from '@/lib/persist';
import { sellFrom, type Sale, type Stock } from '@/lib/sightDayPure';

// A small trader's book: sales and stock, kept on this phone.

type ShopBook = {
  sales: Sale[];
  stock: Stock;
  sell: (s: { item: string; qty: number; total: number }) => { sale: Sale; left: number | null };
  undo: () => Sale | null;
  setStock: (item: string, qty: number, add: boolean) => number;
  dropStock: (item: string) => void;
};

export const useShopBook = create<ShopBook>()(
  persist(
    (set, get) => ({
      sales: [],
      stock: {},
      sell: (s) => {
        const sale: Sale = { id: Crypto.randomUUID(), at: Date.now(), ...s };
        const r = sellFrom(get().stock, s.item, s.qty);
        set({ sales: [sale, ...get().sales].slice(0, 5000), stock: r.stock });
        return { sale, left: r.left };
      },
      undo: () => {
        const [last, ...rest] = get().sales;
        if (!last) return null;
        const stock = last.item in get().stock ? { ...get().stock, [last.item]: get().stock[last.item] + last.qty } : get().stock;
        set({ sales: rest, stock });
        return last;
      },
      setStock: (item, qty, add) => {
        const n = add ? (get().stock[item] ?? 0) + qty : qty;
        set({ stock: { ...get().stock, [item]: n } });
        return n;
      },
      dropStock: (item) => {
        const { [item]: _gone, ...stock } = get().stock;
        set({ stock });
      },
    }),
    { name: 'kin.sight.shopbook', storage: kinStorage, partialize: ({ sales, stock }) => ({ sales, stock }) as unknown as ShopBook },
  ),
);
