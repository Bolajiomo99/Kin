import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kinStorage } from '@/lib/persist';
import { addDay, bump, dayKey, writeDiary, type Counter, type Counts, type DiaryEntry } from '@/lib/everydayPure';
import { addStars } from '@/lib/sightStars';

// Every day with Kin (Kin Sight): days together, counters for little wins, and Kin's diary.

type Win = { text: string; stars: number; at: number };

type Everyday = {
  days: string[];
  counts: Counts;
  diary: DiaryEntry[];
  /** A win waiting to be told (shown once on the next screen that checks). */
  pendingWin: Win | null;
  surpriseDay: string | null;
  /** Marks today as a day together. Returns true the first time each day. */
  visit: () => boolean;
  /** Counts something done; a milestone becomes a little win with moon stars. */
  did: (what: Counter, diaryLine?: string) => Win | null;
  note: (line: string) => void;
  takeWin: () => Win | null;
  openedSurprise: () => boolean;
};

export const useEveryday = create<Everyday>()(
  persist(
    (set, get) => ({
      days: [],
      counts: {},
      diary: [],
      pendingWin: null,
      surpriseDay: null,
      visit: () => {
        const r = addDay(get().days);
        if (r.isNew) set({ days: r.days });
        return r.isNew;
      },
      did: (what, diaryLine) => {
        const r = bump(get().counts, what);
        const win = r.win ? { ...r.win, at: Date.now() } : null;
        set({ counts: r.counts, ...(win ? { pendingWin: win } : {}), ...(diaryLine ? { diary: writeDiary(get().diary, diaryLine) } : {}) });
        if (win) addStars(win.stars, `win:${what}`);
        return win;
      },
      note: (line) => set({ diary: writeDiary(get().diary, line) }),
      takeWin: () => {
        const w = get().pendingWin;
        if (w) set({ pendingWin: null });
        return w;
      },
      openedSurprise: () => {
        const today = dayKey();
        if (get().surpriseDay === today) return false;
        set({ surpriseDay: today });
        addStars(1, 'surprise');
        return true;
      },
    }),
    { name: 'kin.sight.everyday', storage: kinStorage, partialize: (s) => ({ days: s.days, counts: s.counts, diary: s.diary, pendingWin: s.pendingWin, surpriseDay: s.surpriseDay }) as unknown as Everyday },
  ),
);
