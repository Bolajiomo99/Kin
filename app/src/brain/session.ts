import type Anthropic from '@anthropic-ai/sdk';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kinStorage } from '@/lib/persist';

// The conversation as the API sees it. It is append-only while the system prompt and tools stay the same,
// which keeps thinking valid and the prompt cache warm. When those change, or the chat gets long,
// we start a fresh conversation that carries only the last few lines of plain text.

type Msg = Anthropic.Beta.BetaMessageParam;

type Session = {
  sig: string;
  messages: Msg[];
  set: (sig: string, messages: Msg[]) => void;
  clear: () => void;
};

export const useSession = create<Session>()(
  persist(
    (set) => ({
      sig: '',
      messages: [],
      set: (sig, messages) => set({ sig, messages }),
      clear: () => set({ sig: '', messages: [] }),
    }),
    { name: 'kin.session', storage: kinStorage, partialize: ({ sig, messages }) => ({ sig, messages }) },
  ),
);

const MAX = 60;
const CARRY = 6;

function textOf(m: Msg): string {
  if (!m.content) return '';
  if (typeof m.content === 'string') return m.content;
  return m.content
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('')
    .replace(/<context>[\s\S]*?<\/context>\s*/g, '')
    .trim();
}

/** Plain-text tail of a conversation: no thinking, no tools, so it is safe to start a new one with. */
export function carryOver(messages: Msg[]): Msg[] {
  const plain = messages.map((m) => ({ role: m.role, text: textOf(m) })).filter((m) => m.text);
  const tail = plain.slice(-CARRY);
  while (tail.length && tail[0].role !== 'user') tail.shift();
  // Merge same-role neighbours so roles alternate.
  const out: Msg[] = [];
  for (const m of tail) {
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content = `${last.content as string}\n${m.text}`;
    else out.push({ role: m.role, content: m.text });
  }
  return out.length && out[out.length - 1].role === 'assistant' ? out : out.slice(0, -1);
}

/** Messages to send for this signature; resets when the setup changed or it got too long. */
export function startOrContinue(sig: string): Msg[] {
  const s = useSession.getState();
  if (s.sig === sig && s.messages.length < MAX) return s.messages;
  return carryOver(s.messages);
}
