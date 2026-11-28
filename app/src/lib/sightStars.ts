import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kinStorage } from './persist';

// Moon stars earned in Kin Sight (games, little wins, daily surprise). Kin's garden keeps its own
// stars in the Moon Garden; when that lands, addStars moves there and this file only forwards.

type Stars = { stars: number; log: { at: number; n: number; reason: string }[]; owned: string[]; add: (n: number, reason: string) => void; spend: (n: number, item: string) => boolean };

export const useStars = create<Stars>()(
  persist(
    (set, get) => ({
      stars: 0,
      log: [],
      owned: [],
      add: (n, reason) => {
        if (!Number.isFinite(n) || n <= 0) return;
        set({ stars: get().stars + Math.round(n), log: [{ at: Date.now(), n: Math.round(n), reason }, ...get().log].slice(0, 100) });
      },
      spend: (n, item) => {
        if (get().stars < n || get().owned.includes(item)) return false;
        set({ stars: get().stars - n, owned: [...get().owned, item], log: [{ at: Date.now(), n: -n, reason: item }, ...get().log].slice(0, 100) });
        return true;
      },
    }),
    { name: 'kin.sight.stars', storage: kinStorage, partialize: (s) => ({ stars: s.stars, log: s.log, owned: s.owned }) as unknown as Stars },
  ),
);

export const addStars = (n: number, reason: string) => useStars.getState().add(n, reason);
