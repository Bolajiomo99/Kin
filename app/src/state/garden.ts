import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kinStorage } from '@/lib/persist';
import * as G from '@/pet/garden';

export type Photo = { id: string; at: number; pose: string; frame: string; note: string };

type GardenData = {
  stars: number;
  totals: G.Counts;
  best: Partial<Record<G.Game, number>>;
  owned: G.DecorId[];
  placed: G.Placed[];
  wearing: G.DecorId[];
  stickers: string[];
  /** Stickers earned but not yet seen, so the Den can say "new sticker!". */
  fresh: string[];
  quests: G.QuestState;
  allQuestsDay: string | null;
  giftDay: string | null;
  diary: Record<string, G.Counts>;
  album: Photo[];
};

type GardenStore = GardenData & {
  record: (e: G.GardenEvent, n?: number) => void;
  addStars: (n: number, reason?: string) => void;
  finishGame: (game: G.Game, points: number) => number;
  claimGift: (days: number) => G.Gift | null;
  claimQuest: (id: string) => number;
  buy: (id: G.DecorId, level: number) => G.BuyResult;
  place: (id: G.DecorId, x: number, y: number) => void;
  flip: (id: G.DecorId) => void;
  putAway: (id: G.DecorId) => void;
  toggleWear: (id: G.DecorId) => void;
  savePhoto: (p: Omit<Photo, 'id' | 'at'>) => void;
  seeStickers: () => void;
  /** Recheck stickers that depend on outside things (level, days together). */
  checkStickers: (level: number, days: number) => void;
};

const keepDays = 60;

const initial = (): GardenData => ({
  stars: 50, // a small welcome gift so the shop is not empty-handed on day one
  totals: {},
  best: {},
  owned: [],
  placed: [],
  wearing: [],
  stickers: ['hello'],
  fresh: [],
  quests: G.freshQuests(G.dayKey(Date.now())),
  allQuestsDay: null,
  giftDay: null,
  diary: {},
  album: [],
});

export const useGarden = create<GardenStore>()(
  persist(
    (set, get) => {
      // Sticker check needs level and days, which live with the pet. We keep the last seen values here.
      let lastLevel = 1;
      let lastDays = 1;
      const stickersAfter = (d: Partial<GardenData>) => {
        const s = { ...get(), ...d };
        const got = G.newStickers({ totals: s.totals, best: s.best, level: lastLevel, days: lastDays, owned: s.owned.length, photos: s.album.length }, s.stickers);
        return got.length ? { stickers: [...s.stickers, ...got], fresh: [...s.fresh, ...got] } : {};
      };
      const bump = (e: G.GardenEvent, n: number) => {
        const s = get();
        const now = Date.now();
        const day = G.dayKey(now);
        const totals = { ...s.totals, [e]: (s.totals[e] ?? 0) + n };
        const today = { ...(s.diary[day] ?? {}), [e]: ((s.diary[day] ?? {})[e] ?? 0) + n };
        const days = Object.keys(s.diary).sort().slice(-keepDays + 1);
        const diary: Record<string, G.Counts> = {};
        for (const k of days) diary[k] = s.diary[k];
        diary[day] = today;
        return { totals, diary, quests: G.questProgress(s.quests, e, now, n) };
      };
      return {
        ...initial(),
        record: (e, n = 1) => {
          const d = bump(e, n);
          set({ ...d, ...stickersAfter(d) });
        },
        addStars: (n) => set({ stars: Math.max(0, get().stars + Math.round(n)) }),
        finishGame: (game, points) => {
          const stars = G.starsForGame(game, points);
          const best = { ...get().best, [game]: Math.max(get().best[game] ?? 0, points) };
          const d = { ...bump(game, 1), best };
          set({ ...d, stars: get().stars + stars, ...stickersAfter(d) });
          return stars;
        },
        claimGift: (days) => {
          if (!G.canClaimGift(get().giftDay, Date.now())) return null;
          const gift = G.giftFor(days);
          const extra = gift.sticker && !get().stickers.includes(gift.sticker) ? { stickers: [...get().stickers, gift.sticker], fresh: [...get().fresh, gift.sticker] } : {};
          const d = bump('gift', 1);
          set({ ...d, ...extra, giftDay: G.dayKey(Date.now()), stars: get().stars + gift.stars });
          return gift;
        },
        claimQuest: (id) => {
          const now = Date.now();
          const r = G.claimQuest(get().quests, id, now);
          if (!r.stars) return 0;
          const day = G.dayKey(now);
          const allDone = r.state.claimed.length === 3 && get().allQuestsDay !== day;
          const bonus = allDone ? G.ALL_QUESTS_BONUS : 0;
          const d = { ...bump('quest', 1), quests: r.state };
          set({ ...d, stars: get().stars + r.stars + bonus, allQuestsDay: allDone ? day : get().allQuestsDay, ...stickersAfter(d) });
          return r.stars + bonus;
        },
        buy: (id, level) => {
          const r = G.canBuy(id, get().stars, level, get().owned);
          if (!r.ok) return r;
          const def = G.DECOR.find((x) => x.id === id)!;
          const owned = [...get().owned, id];
          const spot = G.DEFAULT_SPOT[id];
          const placed = def.wear ? get().placed : [...get().placed, { id, ...spot }];
          const wearing = def.wear ? [...get().wearing, id] : get().wearing;
          set({ stars: r.stars, owned, placed, wearing, ...stickersAfter({ owned }) });
          return r;
        },
        place: (id, x, y) => {
          const p = G.clampSpot(x, y);
          const rest = get().placed.filter((q) => q.id !== id);
          const old = get().placed.find((q) => q.id === id);
          set({ placed: [...rest, { id, ...p, flip: old?.flip }] });
        },
        flip: (id) => set({ placed: get().placed.map((p) => (p.id === id ? { ...p, flip: !p.flip } : p)) }),
        putAway: (id) => set({ placed: get().placed.filter((p) => p.id !== id) }),
        toggleWear: (id) => set({ wearing: get().wearing.includes(id) ? get().wearing.filter((w) => w !== id) : [...get().wearing, id] }),
        savePhoto: (p) => {
          const album = [{ ...p, id: `${Date.now()}`, at: Date.now() }, ...get().album].slice(0, 60);
          const d = { ...bump('photo', 1), album };
          set({ ...d, ...stickersAfter(d) });
        },
        seeStickers: () => set({ fresh: [] }),
        checkStickers: (level, days) => {
          lastLevel = level;
          lastDays = days;
          const extra = stickersAfter({});
          if ('stickers' in extra) set(extra);
        },
      };
    },
    {
      name: 'kin.garden',
      storage: kinStorage,
      partialize: (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function')) as GardenData,
    },
  ),
);

/** Add moon stars from anywhere (Kin Sight uses this too). */
export const addStars = (n: number, reason = '') => useGarden.getState().addStars(n, reason);

/** Count something Kin and you did together, for quests, stickers and the diary. */
export const recordGarden = (e: G.GardenEvent, n = 1) => useGarden.getState().record(e, n);
