import type { Lang } from '../strings';

// Every other line in the app, keyed by its English words. English needs no table:
// a missing line simply shows in English.
export const phrases: Partial<Record<Lang, Record<string, string>>> = {};
