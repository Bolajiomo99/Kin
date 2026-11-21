import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kinStorage } from '@/lib/persist';
import { useSettings } from '@/state/settings';

// The user pays for their own key, so Kin keeps an honest running total and stops at their limit.
// Prices in USD per million tokens.
export const PRICES: Record<string, { in: number; out: number; cacheRead: number; cacheWrite: number }> = {
  'claude-opus-5-5': { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-sonnet-5-5': { in: 2, out: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

export type Usage = { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };

export function costOf(model: string, u: Usage): number {
  const p = PRICES[model] ?? PRICES['claude-opus-5-5'];
  return (u.input_tokens * p.in + u.output_tokens * p.out + (u.cache_read_input_tokens ?? 0) * p.cacheRead + (u.cache_creation_input_tokens ?? 0) * p.cacheWrite) / 1_000_000;
}

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

type UsageStore = {
  month: string;
  spent: number;
  requests: number;
  add: (model: string, u: Usage) => void;
};

export const useUsage = create<UsageStore>()(
  persist(
    (set, get) => ({
      month: monthKey(),
      spent: 0,
      requests: 0,
      add: (model, u) => {
        const m = monthKey();
        const base = get().month === m ? get() : { spent: 0, requests: 0 };
        set({ month: m, spent: base.spent + costOf(model, u), requests: base.requests + 1 });
      },
    }),
    { name: 'kin.usage', storage: kinStorage, partialize: ({ month, spent, requests }) => ({ month, spent, requests }) },
  ),
);

export function budgetState(): 'ok' | 'warn' | 'over' {
  const { spent, month } = useUsage.getState();
  if (month !== monthKey()) return 'ok';
  const { monthlyLimitUsd, warnAtPct } = useSettings.getState();
  if (!monthlyLimitUsd) return 'ok';
  if (spent >= monthlyLimitUsd) return 'over';
  return spent >= (monthlyLimitUsd * warnAtPct) / 100 ? 'warn' : 'ok';
}
