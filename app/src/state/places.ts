import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Crypto from 'expo-crypto';
import { kinStorage } from '@/lib/persist';

// Places the person saved by standing there ("home", "my shop"). Kept on this phone.

export type Place = { id: string; name: string; lat: number; lon: number };
type Places = { places: Place[]; save: (name: string, at: { lat: number; lon: number }) => Place; remove: (id: string) => void; find: (said: string) => Place | null };

const key = (s: string) => s.toLowerCase().replace(/^(my|the)\s+/, '').trim();

export const usePlaces = create<Places>()(
  persist(
    (set, get) => ({
      places: [],
      save: (name, at) => {
        const p: Place = { id: Crypto.randomUUID(), name: name.trim(), ...at };
        set({ places: [...get().places.filter((x) => key(x.name) !== key(name)), p] });
        return p;
      },
      remove: (id) => set({ places: get().places.filter((p) => p.id !== id) }),
      find: (said) => get().places.find((p) => key(p.name) === key(said)) ?? null,
    }),
    { name: 'kin.sight.places', storage: kinStorage, partialize: ({ places }) => ({ places }) as unknown as Places },
  ),
);
