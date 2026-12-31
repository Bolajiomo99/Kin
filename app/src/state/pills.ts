import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import { kinStorage } from '@/lib/persist';
import { dayKey } from '@/lib/everydayPure';
import type { Dose, Pill } from '@/lib/sightDayPure';

// Medicine times and what was taken. All of it stays on this phone.

type PillStore = {
  pills: Pill[];
  log: Dose[];
  add: (name: string, times: string[]) => Promise<{ pill: Pill; reminds: boolean }>;
  remove: (id: string) => Promise<void>;
  take: (pill: string, time: string) => void;
  untake: (pill: string, time: string) => void;
};

const CHANNEL = 'medicine';

async function schedule(name: string, times: string[]): Promise<string[]> {
  try {
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return [];
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Medicine', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 400, 200, 400, 200, 400] });
    return await Promise.all(
      times.map((time) =>
        Notifications.scheduleNotificationAsync({
          content: { title: 'Medicine time', body: `Time for ${name}. Open Kin and say: I took it.`, data: { kind: 'pill' }, sound: true },
          // A medicine time is an alarm: the phone shouldn't put it off to save battery.
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: Number(time.slice(0, 2)), minute: Number(time.slice(3)), channelId: CHANNEL, delivery: 'alarmClock' },
        }),
      ),
    );
  } catch {
    return [];
  }
}

export const usePills = create<PillStore>()(
  persist(
    (set, get) => ({
      pills: [],
      log: [],
      add: async (name, times) => {
        // Saying the same medicine again changes its times.
        const old = get().pills.find((p) => p.name.toLowerCase() === name.toLowerCase());
        if (old) await Promise.all(old.notifIds.map((n) => Notifications.cancelScheduledNotificationAsync(n).catch(() => {})));
        const pill: Pill = { id: old?.id ?? Crypto.randomUUID(), name, times, notifIds: await schedule(name, times) };
        set({ pills: [...get().pills.filter((p) => p.id !== pill.id), pill] });
        return { pill, reminds: pill.notifIds.length > 0 };
      },
      remove: async (id) => {
        const p = get().pills.find((x) => x.id === id);
        await Promise.all((p?.notifIds ?? []).map((n) => Notifications.cancelScheduledNotificationAsync(n).catch(() => {})));
        set({ pills: get().pills.filter((x) => x.id !== id) });
      },
      take: (pill, time) => {
        const day = dayKey();
        if (get().log.some((d) => d.pill === pill && d.day === day && d.time === time)) return;
        set({ log: [{ pill, day, time, at: Date.now() }, ...get().log].slice(0, 1000) });
      },
      untake: (pill, time) => {
        const day = dayKey();
        set({ log: get().log.filter((d) => !(d.pill === pill && d.day === day && d.time === time)) });
      },
    }),
    { name: 'kin.sight.pills', storage: kinStorage, partialize: ({ pills, log }) => ({ pills, log }) as unknown as PillStore },
  ),
);
