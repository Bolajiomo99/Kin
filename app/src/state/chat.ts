import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Crypto from 'expo-crypto';
import { kinStorage } from '@/lib/persist';
import { runTurn, KinError, type Approval } from '@/brain/agent';
import { say } from '@/lib/voice';
import { phoneLocked } from '@/lib/lock';
import { overlaySay } from '@/lib/overlay';
import { Linking, Platform } from 'react-native';
import { getKey } from '@/lib/keys';
import { freeAnswer, type FreeAnswer } from '@/brain/free';
import { choreIn, STARTERS } from '@/brain/freeChores';
import { GIFTS } from '@/lib/surprisesPure';
import { useTasks } from './tasks';
import { formatLocale, tNow } from '@/i18n';
import { usePet } from './pet';
import { useSettings } from './settings';
import { useCredits } from './credits';

export type ChatItem =
  | { id: string; kind: 'user' | 'kin'; text: string; ts: number }
  | { id: string; kind: 'action'; text: string; ts: number; ok: boolean | null }
  | { id: string; kind: 'approval'; text: string; ts: number; reason: Approval['reason']; answer: boolean | null }
  | { id: string; kind: 'error'; code: KinError['code']; ts: number };

type ChatStore = {
  items: ChatItem[];
  busy: boolean;
  send: (text: string, source?: 'chat' | 'voice' | 'overlay' | 'proactive') => Promise<string | null>;
  answer: (id: string, yes: boolean) => void;
  stop: () => void;
  clear: () => void;
};

const waiting = new Map<string, (yes: boolean) => void>();
let controller: AbortController | null = null;
const id = () => Crypto.randomUUID();

/** Reminders, today's tasks and fun facts need no key. `said` is what the person sees as the task. */
async function doChore(asked: string, said: string): Promise<FreeAnswer | null> {
  const chore = choreIn(asked);
  if (!chore) return null;
  const when = (ms: number) => new Date(ms).toLocaleString(formatLocale[useSettings.getState().language], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  if (chore.kind === 'fact') {
    const facts = GIFTS.filter((g) => g.kind === 'fact' && !g.pack);
    return { text: tNow(facts[Math.floor(Math.random() * facts.length)].text) };
  }
  if (chore.kind === 'tasks') {
    const open = useTasks.getState().tasks.filter((x) => !x.done);
    return { text: open.length ? open.map((x) => `• ${x.title}${x.due ? ` (${when(x.due)})` : ''}`).join('\n') : tNow('All clear! Tell me anything you need to remember.') };
  }
  const task = await useTasks.getState().add({ title: asked === said ? chore.title : said, due: chore.due, by: 'kin' });
  return { text: `✓ ${task.title}, ${when(chore.due)}` };
}

export const useChat = create<ChatStore>()(
  persist(
    (set, get) => {
      const push = (item: ChatItem) => set({ items: [...get().items, item].slice(-300) });
      const patch = (itemId: string, p: Partial<ChatItem>) => set({ items: get().items.map((x) => (x.id === itemId ? ({ ...x, ...p } as ChatItem) : x)) });

      return {
        items: [],
        busy: false,
        send: async (text, source = 'chat') => {
          if (get().busy || !text.trim()) return null;
          push({ id: id(), kind: 'user', text: text.trim(), ts: Date.now() });
          set({ busy: true });
          controller = new AbortController();
          const actionIds = new Map<string, string>();
          try {
            const ownKey = !!(await getKey());
            const viaCredits = !ownKey && useCredits.getState().canAsk();
            const aiOff = Platform.OS === 'ios' && useSettings.getState().aiOk === false;
            if (aiOff || (!ownKey && !viaCredits)) {
              // No Claude key and no credits, or they said no to Anthropic's AI: answer from free sources on the phone instead.
              const { language, userName } = useSettings.getState();
              const asked = STARTERS.find((s) => tNow(s) === text.trim()) ?? text.trim();
              const free = (await doChore(asked, text.trim())) ?? (await freeAnswer(asked, { lang: language, userName, signal: controller.signal, t: tNow, locale: formatLocale[language] }));
              if (controller.signal.aborted) return null;
              push({ id: id(), kind: 'kin', text: free.text, ts: Date.now() });
              if (source !== 'chat') say(free.text);
              overlaySay(free.text);
              // A web page can't be seen behind the lock screen.
              if (free.openUrl && !phoneLocked()) Linking.openURL(free.openUrl).catch(() => {});
              usePet.getState().helped(1, 'talk');
              return free.text;
            }
            const reply = await runTurn(text.trim(), {
              source,
              viaCredits,
              signal: controller.signal,
              ask: (a) =>
                new Promise<boolean>((resolve) => {
                  const aid = id();
                  waiting.set(aid, resolve);
                  push({ id: aid, kind: 'approval', text: a.summary, ts: Date.now(), reason: a.reason, answer: null });
                  if (source !== 'chat') say(`Can I ${a.summary.charAt(0).toLowerCase()}${a.summary.slice(1)}?${useSettings.getState().mode === 'sight' ? ` ${tNow('Hold and say yes or no.')}` : ''}`);
                }),
              onEvent: (e) => {
                if (e.type !== 'tool' || e.decision === 'ask' && e.ok === undefined) return;
                const key = `${e.name}:${e.summary}`;
                const existing = actionIds.get(key);
                if (existing) patch(existing, { ok: e.ok ?? null });
                else {
                  const aid = id();
                  actionIds.set(key, aid);
                  push({ id: aid, kind: 'action', text: e.summary, ts: Date.now(), ok: e.ok ?? null });
                }
              },
            });
            if (reply) {
              push({ id: id(), kind: 'kin', text: reply, ts: Date.now() });
              if (source !== 'chat') say(reply);
              overlaySay(reply);
            }
            usePet.getState().helped(1, 'talk');
            if (viaCredits) useCredits.getState().refresh();
            return reply;
          } catch (e) {
            if (controller?.signal.aborted) return null;
            if (e instanceof KinError && e.code === 'no_credits') useCredits.getState().refresh();
            push({ id: id(), kind: 'error', code: e instanceof KinError ? e.code : 'error', ts: Date.now() });
            return null;
          } finally {
            // Anything still waiting on an answer is a no.
            for (const [k, r] of waiting) {
              r(false);
              waiting.delete(k);
            }
            set({ busy: false });
            controller = null;
          }
        },
        answer: (itemId, yes) => {
          patch(itemId, { answer: yes });
          waiting.get(itemId)?.(yes);
          waiting.delete(itemId);
        },
        stop: () => controller?.abort(),
        clear: () => set({ items: [] }),
      };
    },
    {
      name: 'kin.chat',
      storage: kinStorage,
      partialize: ({ items }) => ({ items: items.map((x) => (x.kind === 'approval' && x.answer === null ? { ...x, answer: false } : x)) }),
    },
  ),
);
