import type { TextStyle } from 'react-native';

// Text styles from the Figma file. Font names match the @expo-google-fonts exports we load.
export const fonts = {
  sora: 'Sora_600SemiBold',
  manropeBold: 'Manrope_700Bold',
  manrope: 'Manrope_500Medium',
  grotesk: 'SpaceGrotesk_500Medium',
  fredoka: 'Fredoka_500Medium',
} as const;

export const typeScale = {
  display: { fontFamily: fonts.sora, fontSize: 34, lineHeight: 40 },
  titleL: { fontFamily: fonts.sora, fontSize: 26, lineHeight: 32 },
  titleM: { fontFamily: fonts.sora, fontSize: 20, lineHeight: 26 },
  titleS: { fontFamily: fonts.manropeBold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.manrope, fontSize: 15, lineHeight: 22 },
  bodyS: { fontFamily: fonts.manrope, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fonts.grotesk, fontSize: 11, lineHeight: 14, letterSpacing: 1.1, textTransform: 'uppercase' },
  button: { fontFamily: fonts.manropeBold, fontSize: 15, lineHeight: 20 },
  bubble: { fontFamily: fonts.fredoka, fontSize: 15, lineHeight: 20 },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof typeScale;
