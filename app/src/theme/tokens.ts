// Moon Garden colours, copied from the Figma variables (collection "Moon Garden", Night and Day).
// The first block is the new set. The old names further down point at the new colours,
// so screens that still use them (Kin Sight, older parts) pick up the new look for free.

const night = {
  bg: '#120F2A',
  bg2: '#1E1640',
  surface: '#221B47',
  raised: '#2D2459',
  line: '#3A3170',
  text: '#FFF6E6',
  soft: '#B9B0DA',
  gold: '#FFC15E',
  goldDeep: '#F39C2E',
  onGold: '#2A1600',
  peach: '#FF9E8A',
  mint: '#6FE3C1',
  lav: '#B69CFF',
  sky: '#7FD0FF',
  danger: '#FF7A85',
  scrim: '#0B08208C',
  glass: '#221B47D1',
} as const;

const day = {
  bg: '#FFF7EC',
  bg2: '#FFE9D6',
  surface: '#FFFFFF',
  raised: '#FFF0DE',
  line: '#F1DFC8',
  text: '#2B2148',
  soft: '#786C93',
  gold: '#F2A23A',
  goldDeep: '#E0851A',
  onGold: '#2A1600',
  peach: '#FF8A73',
  mint: '#25B892',
  lav: '#8C6CF0',
  sky: '#3FA9E8',
  danger: '#E5484D',
  scrim: '#2B214859',
  glass: '#FFFFFFDB',
} as const;

type Base = { [K in keyof typeof night]: string };

/** Old names kept as aliases of the new colours. */
function withAliases(b: Base) {
  return {
    ...b,
    bgBase: b.bg,
    bgSurface: b.surface,
    bgRaised: b.raised,
    bgGlass: b.glass,
    borderSubtle: b.line,
    textPrimary: b.text,
    textSecondary: b.soft,
    textOnAccent: b.onGold,
    glow: b.gold,
    moon: b.sky,
    success: b.mint,
    warning: b.peach,
  };
}

export const palette = { dark: withAliases(night), light: withAliases(day) } as const;

export type Colors = ReturnType<typeof withAliases>;
export type ColorName = keyof Colors;

/** The bright accents used for tiles, needs and chips. Each has a soft tint made with alpha(). */
export const accents = ['gold', 'peach', 'mint', 'lav', 'sky'] as const;
export type Accent = (typeof accents)[number];

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 12, md: 18, lg: 26, card: 26, pill: 999 } as const;

/** Add an alpha value (0..1) to a #RRGGBB colour. */
export function alpha(hex: string, a: number): string {
  const v = Math.round(Math.min(1, Math.max(0, a)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex.slice(0, 7)}${v}`;
}

/** The soft tint behind an accent, the same strength as the Figma "-tint" colours. */
export const tint = (hex: string) => alpha(hex, 0.2);

/** A soft purple shadow, used on cards and floating things. */
export const shadow = (scheme: 'light' | 'dark', strength = 1) => ({
  shadowColor: scheme === 'dark' ? '#05021A' : '#6B4A2A',
  shadowOpacity: (scheme === 'dark' ? 0.35 : 0.12) * strength,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 6 },
  elevation: 4 * strength,
});
