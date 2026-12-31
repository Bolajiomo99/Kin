import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { typeScale, type TypeVariant } from '@/theme/type';
import type { ColorName } from '@/theme/tokens';

type Props = TextProps & { v?: TypeVariant; color?: ColorName; center?: boolean };

/** Old shouty labels ("TO DO") read as friendly sentence case ("To do"), in any language. */
export function sentence(s: string): string {
  if (s !== s.toUpperCase() || s === s.toLowerCase()) return s;
  return (s.charAt(0) + s.slice(1).toLowerCase()).replace(/\bkin\b/g, 'Kin');
}

export function Text({ v = 'body', color = 'textPrimary', center, style, children, ...rest }: Props) {
  const { c } = useTheme();
  const body = v === 'label' && typeof children === 'string' ? sentence(children) : children;
  return (
    <RNText accessibilityRole={v === 'titleL' || v === 'titleM' ? 'header' : undefined} {...rest} style={[typeScale[v], { color: c[color] }, center && { textAlign: 'center' }, style]}>
      {body}
    </RNText>
  );
}
