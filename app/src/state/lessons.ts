import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Crypto from 'expo-crypto';
import { kinStorage } from '@/lib/persist';

// Study notes and book pages, spoken or read with the camera. Kept on this phone.

export type Lesson = { id: string; title: string; text: string; at: number };
type Lessons = { lessons: Lesson[]; add: (title: string, text: string) => Lesson; append: (id: string, text: string) => void; remove: (id: string) => void };

export const useLessons = create<Lessons>()(
  persist(
    (set, get) => ({
      lessons: [],
      add: (title, text) => {
        const l: Lesson = { id: Crypto.randomUUID(), title: title.trim() || 'Note', text: text.trim(), at: Date.now() };
        set({ lessons: [l, ...get().lessons].slice(0, 200) });
        return l;
      },
      append: (id, text) => set({ lessons: get().lessons.map((l) => (l.id === id ? { ...l, text: `${l.text}\n\n${text.trim()}`.trim() } : l)) }),
      remove: (id) => set({ lessons: get().lessons.filter((l) => l.id !== id) }),
    }),
    { name: 'kin.sight.lessons', storage: kinStorage, partialize: ({ lessons }) => ({ lessons }) as unknown as Lessons },
  ),
);
