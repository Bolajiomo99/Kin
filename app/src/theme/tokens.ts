// Colours, spacing and radii, copied from the Figma variables (Kin Color / Kin Scale).

export const palette = {
  light: {
    bgBase: '#FBF7EF',
    bgSurface: '#FFFFFF',
    bgRaised: '#F3ECDD',
    bgGlass: '#FFFFFF',
    borderSubtle: '#E8DFCB',
    textPrimary: '#1B1A2E',
    textSecondary: '#6A6F85',
    textOnAccent: '#FFFFFF',
    gold: '#E0961C',
    glow: '#F5B547',
    moon: '#2C9DB0',
    success: '#2F9E63',
    warning: '#D9822B',
    danger: '#D64545',
  },
  dark: {
    bgBase: '#0B0F1E',
    bgSurface: '#141A2E',
    bgRaised: '#1C2340',
    bgGlass: '#1A2140',
    borderSubtle: '#2A3352',
    textPrimary: '#F6F0E2',
    textSecondary: '#A9B0C8',
    textOnAccent: '#1A1206',
    gold: '#F5B547',
    glow: '#FFD98A',
    moon: '#7FD8E6',
    success: '#6BD49B',
    warning: '#F2A65A',
    danger: '#F27474',
  },
} as const;

export type Colors = { [K in keyof (typeof palette)['dark']]: string };
export type ColorName = keyof Colors;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 24, card: 20, pill: 999 } as const;

/** Add an alpha value (0..1) to a #RRGGBB colour. */
export function alpha(hex: string, a: number): string {
  const v = Math.round(Math.min(1, Math.max(0, a)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex.slice(0, 7)}${v}`;
}
