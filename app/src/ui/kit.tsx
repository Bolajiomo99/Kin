import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha, radius, type ColorName } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useT } from '@/i18n';

export function Screen({ children, scroll = true, footer, style, padTop = true }: { children: ReactNode; scroll?: boolean; footer?: ReactNode; style?: StyleProp<ViewStyle>; padTop?: boolean }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const body = <View style={[{ paddingHorizontal: 20, paddingTop: padTop ? insets.top + 8 : 8, paddingBottom: 24, gap: 14 }, style]}>{children}</View>;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bgBase }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{body}</ScrollView> : <View style={{ flex: 1 }}>{body}</View>}
      {footer ? <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 16, gap: 10 }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Button({ label, onPress, v = 'primary', icon, disabled }: { label: string; onPress?: () => void; v?: BtnVariant; icon?: IconName; disabled?: boolean }) {
  const { c } = useTheme();
  const bg = { primary: c.gold, secondary: c.bgRaised, ghost: 'transparent', danger: alpha(c.danger, 0.16) }[v];
  const fg: ColorName = v === 'primary' ? 'textOnAccent' : v === 'danger' ? 'danger' : v === 'ghost' ? 'gold' : 'textPrimary';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        v === 'secondary' && { borderWidth: 1, borderColor: c.borderSubtle },
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text v="button" color={fg}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Card({ children, style, row, tint }: { children: ReactNode; style?: StyleProp<ViewStyle>; row?: boolean; tint?: ColorName }) {
  const { c } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: tint ? alpha(c[tint], 0.12) : c.bgSurface, borderColor: tint ? 'transparent' : c.borderSubtle },
        row && { flexDirection: 'row', alignItems: 'center', gap: 12 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function IconBox({ name, color = 'gold', size = 36 }: { name: IconName; color?: ColorName; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: alpha(c[color], 0.16), alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size / 2} color={color} />
    </View>
  );
}

export function Toggle({ value, onChange }: { value: boolean; onChange?: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => onChange?.(!value)}
      style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: value ? c.gold : c.bgRaised, borderWidth: value ? 0 : 1, borderColor: c.borderSubtle, justifyContent: 'center' }}
    >
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', marginLeft: value ? 21 : 3 }} />
    </Pressable>
  );
}

export function Row({ icon, iconColor = 'gold', title, sub, right, onPress, value, onToggle }: { icon?: IconName; iconColor?: ColorName; title: string; sub?: string; right?: ReactNode | 'chev'; onPress?: () => void; value?: boolean; onToggle?: (v: boolean) => void }) {
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
      {icon ? <IconBox name={icon} color={iconColor} size={34} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text v="titleS">{title}</Text>
        {sub ? (
          <Text v="bodyS" color="textSecondary">
            {sub}
          </Text>
        ) : null}
      </View>
      {onToggle ? <Toggle value={!!value} onChange={onToggle} /> : right === 'chev' ? <Icon name="chevron" size={20} color="textSecondary" /> : right}
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{inner}</Pressable> : inner;
}

export function RowValue({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Text v="bodyS" color="textSecondary">
        {text}
      </Text>
      <Icon name="chevron" size={18} color="textSecondary" />
    </View>
  );
}

export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress?: () => void; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: on ? c.gold : c.bgRaised, borderWidth: on ? 0 : 1, borderColor: c.borderSubtle }}>
      {icon ? <Icon name={icon} size={16} color={on ? 'textOnAccent' : 'textPrimary'} /> : null}
      <Text v="bodyS" color={on ? 'textOnAccent' : 'textPrimary'}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Pill({ label, color = 'gold' }: { label: string; color?: ColorName }) {
  const { c } = useTheme();
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: alpha(c[color], 0.16) }}>
      <Text v="bodyS" color={color}>
        {label}
      </Text>
    </View>
  );
}

export function Bubble({ text, maxWidth = 300 }: { text: string; maxWidth?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ maxWidth, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: c.bgGlass, borderWidth: 1, borderColor: alpha(c.glow, 0.5), shadowColor: c.gold, shadowOpacity: 0.3, shadowRadius: 24, elevation: 6 }}>
      <Text v="bubble">{text}</Text>
    </View>
  );
}

export function Label({ children }: { children: string }) {
  return (
    <Text v="label" color="textSecondary">
      {children}
    </Text>
  );
}

export function Header({ title, back = true, right }: { title?: string; back?: boolean; right?: ReactNode }) {
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 }}>
      {back ? (
        <Pressable accessibilityLabel={t('Back')} hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
          <Icon name="back" />
        </Pressable>
      ) : null}
      <Text v="titleM" style={{ flex: 1 }}>
        {title ?? ''}
      </Text>
      {right}
    </View>
  );
}

export function Seg<T extends string>({ options, value, onChange, labels }: { options: readonly T[]; value: T; onChange: (v: T) => void; labels?: Partial<Record<T, string>> }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: c.bgRaised }}>
      {options.map((o) => {
        const on = o === value;
        return (
          <Pressable key={o} onPress={() => onChange(o)} style={{ flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 12, backgroundColor: on ? c.gold : 'transparent' }}>
            <Text v="button" color={on ? 'textOnAccent' : 'textSecondary'}>
              {labels?.[o] ?? o}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Input({ label, icon, ...props }: TextInputProps & { label?: string; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text v="bodyS" color="textSecondary">
          {label}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: 16, backgroundColor: c.bgRaised, borderWidth: 1, borderColor: c.borderSubtle }}>
        {icon ? <Icon name={icon} size={18} color="textSecondary" /> : null}
        <TextInput placeholderTextColor={c.textSecondary} {...props} style={[{ flex: 1, paddingVertical: 14, color: c.textPrimary, fontFamily: 'Manrope_500Medium', fontSize: 15 }, props.style]} />
      </View>
    </View>
  );
}

export function Dots({ count, active }: { count: number; active: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignSelf: 'center' }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ height: 8, width: i === active ? 22 : 8, borderRadius: 4, backgroundColor: i === active ? c.gold : c.borderSubtle }} />
      ))}
    </View>
  );
}

export function Steps({ items }: { items: string[] }) {
  const { c } = useTheme();
  return (
    <Card style={{ gap: 10 }}>
      {items.map((t, i) => (
        <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: alpha(c.gold, 0.18), alignItems: 'center', justifyContent: 'center' }}>
            <Text v="bodyS" color="gold">
              {String(i + 1)}
            </Text>
          </View>
          <Text v="bodyS" style={{ flex: 1 }}>
            {t}
          </Text>
        </View>
      ))}
    </Card>
  );
}

export function ProgressBar({ value, color = 'gold' }: { value: number; color?: ColorName }) {
  const { c } = useTheme();
  return (
    <View style={{ height: 10, borderRadius: 5, backgroundColor: c.bgRaised, overflow: 'hidden' }}>
      <View style={{ height: 10, width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, backgroundColor: c[color], borderRadius: 5 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 52, borderRadius: radius.md, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  card: { borderRadius: radius.card, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
});
