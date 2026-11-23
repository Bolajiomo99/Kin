import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kinStorage } from '@/lib/persist';
import type { Lang } from '@/i18n/strings';

export type ThemePref = 'light' | 'dark' | 'system';
export type Language = Lang;
export type Voice = 'soft' | 'bubbly' | 'sleepy' | 'brave';
export type Autonomy = 'ask' | 'do' | 'never';
export type Category = 'email' | 'calendar' | 'social' | 'messages' | 'calls' | 'reminders' | 'phone';
export type Sensitivity = 'calm' | 'normal' | 'eager';

export type SettingsState = {
  onboarded: boolean;
  userName: string;
  kinName: string;
  theme: ThemePref;
  language: Language;
  /** True once the person chose a language themselves; until then Kin follows the phone. */
  languagePicked: boolean;
  /** Language Kin listens for when you talk, like 'ar-EG'. Null means the app language. */
  talkLanguage: string | null;
  /** Currency to show credit prices in. Null means the phone's own currency. */
  priceCurrency: string | null;
  mixLanguages: boolean;
  voice: Voice;
  speechRate: 'slow' | 'normal' | 'fast';
  autonomy: Record<Category, Autonomy>;
  quiet: { enabled: boolean; from: string; to: string; days: boolean[]; urgent: boolean; meetings: boolean; driving: boolean };
  overlay: { enabled: boolean; size: 'tiny' | 'small' | 'big'; edge: 'side' | 'free'; hideFullscreen: boolean; wander: boolean; hiddenApps: string[] };
  wake: { enabled: boolean; phrase: string; sensitivity: Sensitivity; screenOff: boolean; onlyMyVoice: boolean; chime: boolean; pauseLowBattery: boolean; trained: boolean };
  notify: { brief: boolean; briefTime: string; email: boolean; events: boolean; done: boolean; approvals: true; hungry: boolean; levels: boolean; speak: boolean; bubble: boolean; push: boolean };
  monthlyLimitUsd: number;
  warnAtPct: number;
  smartModel: boolean;
  crashReports: boolean;
  usageStats: boolean;
  autoForgetDays: number | null;
  set: (patch: Partial<Omit<SettingsState, 'set' | 'setAutonomy' | 'reset'>>) => void;
  setAutonomy: (c: Category, a: Autonomy) => void;
  reset: () => void;
};

export const defaultAutonomy: Record<Category, Autonomy> = {
  email: 'ask',
  calendar: 'do',
  social: 'ask',
  messages: 'ask',
  calls: 'ask',
  reminders: 'do',
  phone: 'ask',
};

const defaults = {
  onboarded: false,
  userName: '',
  kinName: 'Kin',
  theme: 'system' as ThemePref,
  language: 'en' as Language,
  languagePicked: false,
  talkLanguage: null as string | null,
  priceCurrency: null as string | null,
  mixLanguages: true,
  voice: 'soft' as Voice,
  speechRate: 'normal' as const,
  autonomy: defaultAutonomy,
  quiet: { enabled: true, from: '22:00', to: '07:00', days: [true, true, true, true, true, true, true], urgent: true, meetings: true, driving: false },
  overlay: { enabled: true, size: 'small' as const, edge: 'free' as const, hideFullscreen: true, wander: true, hiddenApps: [] as string[] },
  wake: { enabled: false, phrase: 'Hey Kin', sensitivity: 'normal' as Sensitivity, screenOff: true, onlyMyVoice: true, chime: true, pauseLowBattery: false, trained: false },
  notify: { brief: true, briefTime: '08:00', email: true, events: true, done: true, approvals: true as const, hungry: true, levels: false, speak: true, bubble: true, push: true },
  monthlyLimitUsd: 10,
  warnAtPct: 80,
  smartModel: true,
  crashReports: true,
  usageStats: false,
  autoForgetDays: null as number | null,
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaults,
      set: (patch) => set(patch),
      setAutonomy: (c, a) => set((s) => ({ autonomy: { ...s.autonomy, [c]: a } })),
      reset: () => set(defaults),
    }),
    {
      name: 'kin.settings',
      storage: kinStorage,
      version: 2,
      // v2: the floating fox stays where it's dropped; the old left/right choices pinned it to one side.
      migrate: (old, v) => {
        const s = old as SettingsState;
        if (v < 2 && s?.overlay) s.overlay = { ...s.overlay, edge: 'free' };
        return s;
      },
    },
  ),
);
