import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kinStorage } from '@/lib/persist';

// Things the person named: the code on a pack, or a sticker they put on a door, a tin or a shelf.
// Kept on this phone, so finding them again works with no internet.

export type Thing = { code: string; name: string; at: number };
type Things = { things: Thing[]; save: (code: string, name: string) => void; remove: (code: string) => void; find: (code: string) => Thing | null };

export const useThings = create<Things>()(
  persist(
    (set, get) => ({
      things: [],
      save: (code, name) => set({ things: [{ code, name: name.trim(), at: Date.now() }, ...get().things.filter((x) => x.code !== code)].slice(0, 500) }),
      remove: (code) => set({ things: get().things.filter((x) => x.code !== code) }),
      find: (code) => get().things.find((x) => x.code === code) ?? null,
    }),
    { name: 'kin.sight.things', storage: kinStorage, partialize: ({ things }) => ({ things }) as unknown as Things },
  ),
);
