import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import { kinStorage } from '@/lib/persist';

export type Task = { id: string; title: string; due: number | null; done: boolean; notifId: string | null; createdAt: number; by: 'you' | 'kin' };

type TaskStore = {
  tasks: Task[];
  add: (t: { title: string; due?: number | null; by?: Task['by'] }) => Promise<Task>;
  toggle: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  update: (id: string, patch: Partial<Pick<Task, 'title' | 'due'>>) => Promise<void>;
};

async function schedule(title: string, due: number | null) {
  if (!due || due <= Date.now()) return null;
  try {
    return await Notifications.scheduleNotificationAsync({
      content: { title: 'Kin', body: title, data: { kind: 'reminder' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(due) },
    });
  } catch {
    return null;
  }
}

const cancel = (id: string | null) => (id ? Notifications.cancelScheduledNotificationAsync(id).catch(() => {}) : Promise.resolve());

export const useTasks = create<TaskStore>()(
  persist(
    (set, get) => ({
      tasks: [],
      add: async ({ title, due = null, by = 'you' }) => {
        const t: Task = { id: Crypto.randomUUID(), title: title.trim(), due, done: false, notifId: await schedule(title, due), createdAt: Date.now(), by };
        set({ tasks: [t, ...get().tasks] });
        return t;
      },
      toggle: async (id) => {
        const t = get().tasks.find((x) => x.id === id);
        if (!t) return;
        if (!t.done) await cancel(t.notifId);
        const notifId = t.done ? await schedule(t.title, t.due) : null;
        set({ tasks: get().tasks.map((x) => (x.id === id ? { ...x, done: !x.done, notifId } : x)) });
      },
      remove: async (id) => {
        await cancel(get().tasks.find((x) => x.id === id)?.notifId ?? null);
        set({ tasks: get().tasks.filter((x) => x.id !== id) });
      },
      update: async (id, patch) => {
        const t = get().tasks.find((x) => x.id === id);
        if (!t) return;
        await cancel(t.notifId);
        const next = { ...t, ...patch };
        next.notifId = next.done ? null : await schedule(next.title, next.due);
        set({ tasks: get().tasks.map((x) => (x.id === id ? next : x)) });
      },
    }),
    { name: 'kin.tasks', storage: kinStorage, partialize: ({ tasks }) => ({ tasks }) },
  ),
);
