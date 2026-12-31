import { useTheme } from '@/theme/ThemeProvider';

// Sight Garden: the Moon Garden look made for Kin Sight. Big, warm and calm, with strong
// contrast (7:1 or more for text). Night is the main look; Day is the same garden in daylight.

const shared = {
  gold: '#FFC857',
  peach: '#FFB59A',
  mint: '#7FE0C2',
  sky: '#9FD3FF',
  lav: '#C9B8FF',
  pink: '#FF9EC7',
  coral: '#FF8A80',
  ink: '#1F1747',
  firefly: '#FFC857',
} as const;

export const garden = {
  night: {
    ...shared,
    bg1: '#2B2466',
    bg2: '#4A2550',
    text: '#FFF6E8',
    muted: '#E6DCF7',
    card: '#3A3378',
    cardOn: '#463E8C',
    cardLine: 'rgba(255,255,255,0.12)',
    hill: '#3A2A6E',
    hill2: '#30235F',
    star: 'rgba(255,246,232,0.6)',
    bubble: '#FFF6E8',
    bubbleText: '#1F1747',
    camera: '#140F33',
    outline: '#FFF6E8',
    softPill: '#C9B8FF',
  },
  day: {
    ...shared,
    bg1: '#FFF6E8',
    bg2: '#F3E8FF',
    text: '#1F1747',
    muted: '#5B5285',
    card: '#FFFFFF',
    cardOn: '#FFF3D6',
    cardLine: '#E6DCF7',
    hill: '#E9DDFB',
    hill2: '#DCCBF7',
    star: '#B9A6F0',
    bubble: '#FFFFFF',
    bubbleText: '#1F1747',
    camera: '#EDE6FF',
    outline: '#1F1747',
    softPill: '#5B5285',
  },
} as const;

export type GardenColors = { [K in keyof (typeof garden)['night']]: string };
export type GardenColor = keyof GardenColors;

/** The bright colours used for tiles, chips and highlights. */
export type Tint = 'gold' | 'peach' | 'mint' | 'sky' | 'lav' | 'pink' | 'coral';

export const gardenFonts = {
  title: 'Fredoka_600SemiBold',
  titleBold: 'Fredoka_700Bold',
  kin: 'Fredoka_500Medium',
  body: 'Manrope_600SemiBold',
  bodyBold: 'Manrope_700Bold',
  bodyHeavy: 'Manrope_800ExtraBold',
} as const;

export function useGarden(): GardenColors & { day: boolean } {
  const { scheme } = useTheme();
  return scheme === 'light' ? { ...garden.day, day: true } : { ...garden.night, day: false };
}

/** Bright colours are for shapes. As words on the pale day background they need these deeper twins (all at least 4.5 to 1). */
const deep: Record<Tint, string> = { gold: '#7A4B00', peach: '#8A3A1C', mint: '#0F5C43', sky: '#155A80', lav: '#5B3FB0', pink: '#8E2060', coral: '#9A2530' };
export function wordColor(name: string | undefined, c: GardenColors & { day: boolean }): string {
  const seen = toGarden(name, c);
  if (!c.day) return seen;
  const tint = (Object.keys(deep) as Tint[]).find((k) => c[k] === seen);
  return tint ? deep[tint] : seen;
}

/** Old theme colour names still used by older Kin Sight screens, mapped onto the garden. */
export const legacyColor: Record<string, GardenColor> = {
  textPrimary: 'text',
  textSecondary: 'muted',
  textOnAccent: 'ink',
  gold: 'gold',
  glow: 'gold',
  moon: 'sky',
  success: 'mint',
  warning: 'peach',
  danger: 'coral',
  bgBase: 'bg1',
  bgSurface: 'card',
  bgRaised: 'cardOn',
  bgGlass: 'card',
  borderSubtle: 'cardLine',
};

export const toGarden = (name: string | undefined, c: GardenColors): string => {
  if (!name) return c.text;
  if (name.startsWith('#') || name.startsWith('rgb')) return name;
  const key = (name in c ? name : legacyColor[name]) as GardenColor | undefined;
  return key ? c[key] : c.text;
};

/** The garden colours under the old theme names, for screens that still use `c.gold` and friends. */
export function useSightColors(): GardenColors & Record<keyof typeof legacyColor, string> & { day: boolean } {
  const g = useGarden();
  const out: Record<string, string | boolean> = { ...g };
  for (const [k, v] of Object.entries(legacyColor)) out[k] = g[v];
  return out as GardenColors & Record<keyof typeof legacyColor, string> & { day: boolean };
}
