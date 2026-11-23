import type { Lang } from '../strings';
import { ar } from './ar';
import { az } from './az';
import { de } from './de';
import { es } from './es';
import { fr } from './fr';
import { ja } from './ja';
import { kk } from './kk';
import { ko } from './ko';
import { ky } from './ky';
import { pcm } from './pcm';
import { pt } from './pt';
import { ru } from './ru';
import { tk } from './tk';
import { tr } from './tr';
import { tt } from './tt';
import { ug } from './ug';
import { uk } from './uk';
import { uz } from './uz';
import { vi } from './vi';
import { zh } from './zh';
import { zhHant } from './zhHant';

// Every other line in the app, keyed by its English words. English needs no table:
// a missing line simply shows in English. Languages added later also carry the short
// keyed lines from strings.ts here (welcomeTitle, hatched…).
export const phrases: Partial<Record<Lang, Record<string, string>>> = { ar, az, de, es, fr, ja, kk, ko, ky, pcm, pt, ru, tk, tr, tt, ug, uk, uz, vi, zh, zhHant };
