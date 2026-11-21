import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { typeScale, type TypeVariant } from '@/theme/type';
import type { ColorName } from '@/theme/tokens';

type Props = TextProps & { v?: TypeVariant; color?: ColorName; center?: boolean };

export function Text({ v = 'body', color = 'textPrimary', center, style, ...rest }: Props) {
  const { c } = useTheme();
  return <RNText {...rest} style={[typeScale[v], { color: c[color] }, center && { textAlign: 'center' }, style]} />;
}
