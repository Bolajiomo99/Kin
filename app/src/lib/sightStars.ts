import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kinStorage } from './persist';
import { useGarden, addStars as gardenStars } from '@/state/garden';
import { buy, type ShopItem } from './everydayPure';

// Moon stars are one purse for Kin and Kin Sight: they live in the Moon Garden. Kin Sight only keeps
// which of its own treats (story packs, sounds) were bought with them.

type SightShop = { owned: string[]; setOwned: (o: string[]) => void };

const useSightShop = create<SightShop>()(
  persist((set) => ({ owned: [], setOwned: (owned) => set({ owned }) }), {
    name: 'kin.sight.stars',
    storage: kinStorage,
    partialize: (s) => ({ owned: s.owned }) as unknown as SightShop,
  }),
);

export const addStars = (n: number, reason: string) => {
  if (Number.isFinite(n) && n > 0) gardenStars(n, reason);
};

/** Stars and treats, for screens. */
export function useStars() {
  const stars = useGarden((s) => s.stars);
  const owned = useSightShop((s) => s.owned);
  return { stars, owned };
}

/** Buys a Kin Sight treat with moon stars. */
export function buyTreat(item: ShopItem) {
  const r = buy(useGarden.getState().stars, useSightShop.getState().owned, item);
  if (!r.ok) return r;
  useGarden.setState({ stars: r.stars });
  useSightShop.getState().setOwned(r.owned);
  return r;
}

/** The treats bought so far (outside React). */
export const ownedTreats = () => useSightShop.getState().owned;
