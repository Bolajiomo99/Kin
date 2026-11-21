import { useCallback } from 'react';
import { useSettings } from '@/state/settings';
import { dictionaries, en, type Lang, type Strings } from './strings';

export type StringKey = keyof Strings;

export function translate(lang: Lang, key: StringKey, vars: Record<string, string | number> = {}) {
  const raw = dictionaries[lang]?.[key] ?? en[key];
  return raw.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

export function useT() {
  const lang = useSettings((s) => s.language);
  return useCallback((key: StringKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
}

export const languageNames: Record<Lang, string> = { en: 'English', pcm: 'Naija Pidgin', fr: 'Français', de: 'Deutsch', es: 'Español' };
export const speechLocale: Record<Lang, string> = { en: 'en-US', pcm: 'en-NG', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' };
