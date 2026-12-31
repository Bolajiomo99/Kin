import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Crypto from 'expo-crypto';
import { kinStorage } from '@/lib/persist';
import { runTurn, KinError, type Approval } from '@/brain/agent';
import { say } from '@/lib/voice';
import { overlaySay } from '@/lib/overlay';
import { Linking, Platform } from 'react-native';
import { getKey } from '@/lib/keys';
import { freeAnswer } from '@/brain/free';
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
              const free = await freeAnswer(text.trim(), { lang: language, userName, signal: controller.signal, t: tNow, locale: formatLocale[language] });
              if (controller.signal.aborted) return null;
              push({ id: id(), kind: 'kin', text: free.text, ts: Date.now() });
              if (source !== 'chat') say(free.text);
              overlaySay(free.text);
              if (free.openUrl) Linking.openURL(free.openUrl).catch(() => {});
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
