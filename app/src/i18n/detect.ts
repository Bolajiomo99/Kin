import type { Lang } from './strings';

/** The app language that best fits the phone's own language, for the first launch. */
export function langFromLocale(tag: string | null | undefined): Lang {
  const code = (tag ?? '').toLowerCase().split(/[-_]/)[0];
  if (code === 'pcm') return 'pcm';
  return (['fr', 'de', 'es', 'ar', 'zh'] as Lang[]).find((l) => l === code) ?? 'en';
}
