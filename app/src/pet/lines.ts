import { translate, type StringKey } from '@/i18n';
import type { Lang } from '@/i18n/strings';
import type { Mood } from './engine';

/** What Kin says in its bubble on the Den for a given mood. */
export function moodLine(lang: Lang, mood: Mood, vars: { user: string; level: number }, hour: number): string {
  const greet: StringKey = hour < 12 ? 'greetMorning' : hour < 18 ? 'greetDay' : 'greetEvening';
  const key: Record<Mood, StringKey> = { missedYou: 'greetMissed', proud: 'proud', hungry: 'hungry', sleepy: 'sleepy', playful: 'playful', happy: greet, calm: greet };
  return translate(lang, key[mood], vars);
}
