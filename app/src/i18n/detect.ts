import { langs, type Lang } from './strings';

/** The app language that best fits the phone's own language, for the first launch. */
export function langFromLocale(tag: string | null | undefined): Lang {
  const t = (tag ?? '').toLowerCase().replace(/_/g, '-');
  const code = t.split('-')[0];
  if (code === 'zh') return /hant|-tw|-hk|-mo/.test(t) ? 'zhHant' : 'zh';
  if (code === 'pcm') return 'pcm';
  return (langs as readonly string[]).includes(code) ? (code as Lang) : 'en';
}
