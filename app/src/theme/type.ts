import type { TextStyle } from 'react-native';

// Two friendly fonts only: Fredoka for titles and Kin's voice, Manrope for reading.
// Font names match the @expo-google-fonts exports we load in app/_layout.tsx.
export const fonts = {
  fredoka: 'Fredoka_600SemiBold',
  fredokaMedium: 'Fredoka_500Medium',
  manrope: 'Manrope_500Medium',
  manropeBold: 'Manrope_700Bold',
  manropeHeavy: 'Manrope_800ExtraBold',
} as const;

export const typeScale = {
  display: { fontFamily: fonts.fredoka, fontSize: 34, lineHeight: 40 },
  titleL: { fontFamily: fonts.fredoka, fontSize: 26, lineHeight: 32 },
  titleM: { fontFamily: fonts.fredoka, fontSize: 20, lineHeight: 26 },
  titleS: { fontFamily: fonts.fredoka, fontSize: 17, lineHeight: 22 },
  bubble: { fontFamily: fonts.fredokaMedium, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.manrope, fontSize: 15, lineHeight: 22 },
  bodyBold: { fontFamily: fonts.manropeBold, fontSize: 15, lineHeight: 22 },
  bodyS: { fontFamily: fonts.manrope, fontSize: 13, lineHeight: 18 },
  tiny: { fontFamily: fonts.manropeBold, fontSize: 11, lineHeight: 14 },
  // Was an all-caps label. Now a calm, small heading in normal case.
  label: { fontFamily: fonts.manropeBold, fontSize: 13, lineHeight: 18 },
  button: { fontFamily: fonts.manropeHeavy, fontSize: 16, lineHeight: 20 },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof typeScale;
