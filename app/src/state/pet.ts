import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kinStorage } from '@/lib/persist';
import * as E from '@/pet/engine';
import { recordGarden } from './garden';

type PetStore = E.PetState & {
  /** Set for one render cycle after a level up, so the Den can celebrate. */
  justLeveled: number | null;
  missed: boolean;
  hatched: boolean;
  open: () => void;
  feed: (f: E.Food) => boolean;
  pat: () => void;
  play: (score: number) => void;
  sleep: () => void;
  wake: () => void;
  /** Kin helped you. `event` says what kind of help, for quests and the diary (talk or task). */
  helped: (amount?: number, event?: 'talk' | 'task') => void;
  clearLevelUp: () => void;
  hatch: () => void;
};

export const usePet = create<PetStore>()(
  persist(
    (set, get) => {
      // Apply a change and note if we climbed a level.
      const apply = (next: E.PetState) => {
        const before = E.levelOf(get().xp);
        const after = E.levelOf(next.xp);
        set({ ...next, justLeveled: after > before ? after : get().justLeveled });
      };
      return {
        ...E.newPet(Date.now()),
        justLeveled: null,
        missed: false,
        hatched: false,
        open: () => {
          const { state, missed } = E.greet(get(), Date.now());
          set({ ...state, missed });
        },
        feed: (f) => {
          const r = E.feed(E.tick(get(), Date.now()), f, Date.now());
          if (!r.full) {
            apply(r.state);
            recordGarden('feed');
          }
          return !r.full;
        },
        pat: () => {
          apply(E.pat(get(), Date.now()));
          recordGarden('pat');
        },
        play: (score) => apply(E.play(E.tick(get(), Date.now()), score, Date.now())),
        sleep: () => {
          set(E.sleep(E.tick(get(), Date.now())));
          recordGarden('nap');
        },
        wake: () => set(E.wake(E.tick(get(), Date.now()), Date.now())),
        helped: (amount, event = 'task') => {
          apply(E.helped(get(), amount, Date.now()));
          recordGarden(event);
        },
        clearLevelUp: () => set({ justLeveled: null, missed: false }),
        // The egg hatches at the end of onboarding: jump straight to level 2.
        hatch: () => apply({ ...get(), xp: Math.max(get().xp, E.xpForLevel(2)), lastSeen: Date.now() }),
      };
    },
    {
      name: 'kin.pet',
      storage: kinStorage,
      partialize: ({ justLeveled, missed, ...rest }) => Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v !== 'function')) as E.PetState,
    },
  ),
);

export const useStage = () => usePet((s) => E.stageOf(s.xp));
export const useLevel = () => usePet((s) => E.levelOf(s.xp));
