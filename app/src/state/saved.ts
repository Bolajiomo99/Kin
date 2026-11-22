import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Crypto from 'expo-crypto';
import { kinStorage } from '@/lib/persist';
import { appOf } from '@/lib/links';

// Posts and videos the user asked Kin to keep, from YouTube, TikTok, Instagram and the rest.
// Kin keeps the link with a title and note on the phone; the video itself stays on the platform.

export type Saved = { id: string; url: string; title: string; app: string; note: string | null; at: number };

type SavedStore = {
  items: Saved[];
  add: (s: { url: string; title?: string | null; note?: string | null }) => Saved;
  remove: (id: string) => void;
};

export const useSaved = create<SavedStore>()(
  persist(
    (set, get) => ({
      items: [],
      add: ({ url, title, note }) => {
        const clean = url.trim();
        const old = get().items.find((i) => i.url === clean);
        if (old) return old;
        const s: Saved = { id: Crypto.randomUUID(), url: clean, title: title?.trim() || clean, app: appOf(clean), note: note?.trim() || null, at: Date.now() };
        set({ items: [s, ...get().items] });
        return s;
      },
      remove: (id) => set({ items: get().items.filter((i) => i.id !== id) }),
    }),
    { name: 'kin.saved', storage: kinStorage },
  ),
);
