import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Notifications from 'expo-notifications';
import { kinStorage } from '@/lib/persist';
import { tNow } from '@/i18n';

// Things Kin does on its own each day. Each one is a daily notification; tapping it lets Kin do the job in chat.

export type RoutineId = 'morning' | 'evening' | 'water' | 'inbox';
export type Routine = { on: boolean; time: string; notifIds: string[] };

export const routineInfo: Record<RoutineId, { title: string; sub: string; prompt: string; ping: string; times?: string[] }> = {
  morning: { title: 'Morning briefing', sub: 'Weather-free summary of your day: calendar, tasks, important email', prompt: 'Give me my morning briefing: what is on my calendar today, my open tasks, and any important unread email. Keep it short and cheerful.', ping: 'Good morning! Want your briefing?' },
  evening: { title: 'Evening wrap-up', sub: 'What got done and what is coming tomorrow', prompt: 'Do my evening wrap-up: what I finished today and what is coming tomorrow. Short and kind.', ping: 'Day done? Let us wrap up.' },
  water: { title: 'Water breaks', sub: 'A little nudge to drink water, four times a day', prompt: 'I just drank some water!', ping: 'Sip sip! Time for some water 💧', times: ['10:00', '13:00', '16:00', '19:00'] },
  inbox: { title: 'Inbox check', sub: 'Kin looks for email that needs you', prompt: 'Check my unread email from today and tell me only what needs my attention.', ping: 'Shall I check your inbox?' },
};

type Store = {
  routines: Record<RoutineId, Routine>;
  set: (id: RoutineId, p: Partial<Pick<Routine, 'on' | 'time'>>) => Promise<void>;
};

async function schedule(id: RoutineId, r: Routine): Promise<string[]> {
  for (const n of r.notifIds) await Notifications.cancelScheduledNotificationAsync(n).catch(() => {});
  if (!r.on) return [];
  const info = routineInfo[id];
  const ids: string[] = [];
  for (const t of info.times ?? [r.time]) {
    const [hour, minute] = t.split(':').map(Number);
    try {
      ids.push(
        await Notifications.scheduleNotificationAsync({
          content: { title: 'Kin', body: tNow(info.ping), data: { kind: 'routine', routine: id } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
        }),
      );
    } catch {}
  }
  return ids;
}

export const useRoutines = create<Store>()(
  persist(
    (set, get) => ({
      routines: {
        morning: { on: false, time: '07:30', notifIds: [] },
        evening: { on: false, time: '20:30', notifIds: [] },
        water: { on: false, time: '10:00', notifIds: [] },
        inbox: { on: false, time: '12:00', notifIds: [] },
      },
      set: async (id, p) => {
        const next = { ...get().routines[id], ...p };
        next.notifIds = await schedule(id, next);
        set({ routines: { ...get().routines, [id]: next } });
      },
    }),
    { name: 'kin.routines', storage: kinStorage, partialize: ({ routines }) => ({ routines }) },
  ),
);
