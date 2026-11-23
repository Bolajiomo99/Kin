import { useCallback } from 'react';
import { useSettings } from '@/state/settings';
import { dictionaries, en, type Lang, type Strings } from './strings';
import { phrases } from './phrases';
export { langFromLocale } from './detect';

export type StringKey = keyof Strings;
type Vars = Record<string, string | number>;

const fill = (raw: string, vars: Vars) => raw.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

/**
 * One line in the app's language. Pass a short key from strings.ts, or the English
 * sentence itself: the English is both the lookup and the fallback, so nothing is ever blank.
 */
export function translate(lang: Lang, key: StringKey | (string & {}), vars: Vars = {}) {
  const raw = key in en ? (dictionaries[lang] as Partial<Strings>)[key as StringKey] ?? en[key as StringKey] : phrases[lang]?.[key] ?? key;
  return fill(raw, vars);
}

export function useT() {
  const lang = useSettings((s) => s.language);
  return useCallback((key: StringKey | (string & {}), vars?: Vars) => translate(lang, key, vars), [lang]);
}

/** For code outside components (notifications, the brain). */
export const tNow = (key: StringKey | (string & {}), vars?: Vars) => translate(useSettings.getState().language, key, vars);

/** Each language written in itself, so people can always find their own. */
export const languageNames: Record<Lang, string> = {
  en: 'English',
  pcm: 'Naija Pidgin',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
  ar: 'العربية',
  zh: '中文',
};
/** The same, in English, for the brain's instructions. */
export const languageEnglish: Record<Lang, string> = {
  en: 'English',
  pcm: 'Nigerian Pidgin',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  ar: 'Arabic',
  zh: 'Chinese (Simplified)',
};
export const speechLocale: Record<Lang, string> = { en: 'en-US', pcm: 'en-NG', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', ar: 'ar-SA', zh: 'zh-CN' };
/** Locale for dates, times and numbers. */
export const formatLocale: Record<Lang, string> = { en: 'en-GB', pcm: 'en-NG', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', ar: 'ar', zh: 'zh-CN' };

export const isRtl = (lang: Lang) => lang === 'ar';

/**
 * Languages you can talk to Kin in by voice. Typing works in any language at all;
 * for speaking, the phone's speech service needs to know which language to listen for.
 */
export const talkLocales: { tag: string; name: string }[] = [
  { tag: 'en-US', name: 'English (US)' },
  { tag: 'en-GB', name: 'English (UK)' },
  { tag: 'en-NG', name: 'English (Nigeria) · Pidgin' },
  { tag: 'ar-SA', name: 'العربية (السعودية)' },
  { tag: 'ar-EG', name: 'العربية (مصر)' },
  { tag: 'ar-AE', name: 'العربية (الإمارات)' },
  { tag: 'zh-CN', name: '中文 (普通话)' },
  { tag: 'zh-TW', name: '中文 (台灣)' },
  { tag: 'yue-HK', name: '粵語 (香港)' },
  { tag: 'fr-FR', name: 'Français' },
  { tag: 'de-DE', name: 'Deutsch' },
  { tag: 'es-ES', name: 'Español (España)' },
  { tag: 'es-MX', name: 'Español (México)' },
  { tag: 'pt-BR', name: 'Português (Brasil)' },
  { tag: 'it-IT', name: 'Italiano' },
  { tag: 'nl-NL', name: 'Nederlands' },
  { tag: 'tr-TR', name: 'Türkçe' },
  { tag: 'ru-RU', name: 'Русский' },
  { tag: 'uk-UA', name: 'Українська' },
  { tag: 'pl-PL', name: 'Polski' },
  { tag: 'hi-IN', name: 'हिन्दी' },
  { tag: 'ur-PK', name: 'اردو' },
  { tag: 'fa-IR', name: 'فارسی' },
  { tag: 'he-IL', name: 'עברית' },
  { tag: 'bn-BD', name: 'বাংলা' },
  { tag: 'id-ID', name: 'Bahasa Indonesia' },
  { tag: 'ms-MY', name: 'Bahasa Melayu' },
  { tag: 'th-TH', name: 'ไทย' },
  { tag: 'vi-VN', name: 'Tiếng Việt' },
  { tag: 'ja-JP', name: '日本語' },
  { tag: 'ko-KR', name: '한국어' },
  { tag: 'sw-KE', name: 'Kiswahili' },
  { tag: 'yo-NG', name: 'Yorùbá' },
  { tag: 'ig-NG', name: 'Igbo' },
  { tag: 'ha-NG', name: 'Hausa' },
  { tag: 'am-ET', name: 'አማርኛ' },
  { tag: 'zu-ZA', name: 'isiZulu' },
];

// Scripts that tell us the language of a reply on their own, so Kin reads it in the right voice.
const scripts: [RegExp, string][] = [
  [/[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g, 'ar'],
  [/[぀-ヿ]/g, 'ja-JP'],
  [/[가-힯ᄀ-ᇿ]/g, 'ko-KR'],
  [/[一-鿿㐀-䶿]/g, 'zh-CN'],
  [/[Ѐ-ӿ]/g, 'ru-RU'],
  [/[֐-׿]/g, 'he-IL'],
  [/[ऀ-ॿ]/g, 'hi-IN'],
  [/[ঀ-৿]/g, 'bn-BD'],
  [/[฀-๿]/g, 'th-TH'],
  [/[Ͱ-Ͽ]/g, 'el-GR'],
  [/[ሀ-፿]/g, 'am-ET'],
];

/**
 * Which voice should read `text` aloud. A reply written in a script of its own (Arabic, Chinese,
 * Japanese…) gets that language's voice; anything in Latin letters uses `fallback`.
 * Arabic-script text keeps the fallback when that is already an Arabic-script language (Urdu, Persian).
 */
export function voiceLocaleFor(text: string, fallback: string): string {
  const letters = text.replace(/[\s\d\p{P}\p{S}]/gu, '').length || 1;
  for (const [re, tag] of scripts) {
    const n = text.match(re)?.length ?? 0;
    if (n / letters < 0.3) continue;
    if (tag === 'ar') return /^(ar|ur|fa)/.test(fallback) ? fallback : 'ar-SA';
    if (tag === 'zh-CN') return /^(zh|yue)/.test(fallback) ? fallback : 'zh-CN';
    return tag;
  }
  return fallback;
}
