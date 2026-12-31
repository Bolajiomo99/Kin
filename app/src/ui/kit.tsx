import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha, radius, shadow, tint, type ColorName } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useClockStrip } from './ClockStrip';
import { useT } from '@/i18n';

/** Space a tab screen leaves at the bottom so nothing hides behind the floating tab bar. */
export const TAB_SPACE = 120;

export function Screen({ children, scroll = true, footer, style, padTop = true, bg, tabs }: { children: ReactNode; scroll?: boolean; footer?: ReactNode; style?: StyleProp<ViewStyle>; padTop?: boolean; bg?: ReactNode; tabs?: boolean }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const clock = useClockStrip(c.bg);
  const body = <View style={[{ paddingHorizontal: 20, paddingTop: padTop ? insets.top + 8 : 8, paddingBottom: tabs ? TAB_SPACE : 28, gap: 14 }, style]}>{children}</View>;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg }}>
      {bg ?? <Backdrop />}
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" {...(bg ? null : clock.scroll)}>{body}</ScrollView> : <View style={{ flex: 1 }}>{body}</View>}
      {footer ? <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 16, gap: 10 }}>{footer}</View> : null}
      {clock.strip}
    </KeyboardAvoidingView>
  );
}

/** The soft glow behind ordinary screens: a warm moon in the corner and a few stars at night. */
export function Backdrop() {
  const { c, scheme } = useTheme();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={{ position: 'absolute', top: -120, right: -90, width: 300, height: 300, borderRadius: 150, backgroundColor: alpha(c.gold, scheme === 'dark' ? 0.1 : 0.16) }} />
      <View style={{ position: 'absolute', top: -60, right: -30, width: 170, height: 170, borderRadius: 85, backgroundColor: alpha(c.gold, scheme === 'dark' ? 0.08 : 0.12) }} />
      {scheme === 'dark'
        ? STARS.map(([x, y, s], i) => <View key={i} style={{ position: 'absolute', left: `${x}%`, top: y, width: s, height: s, borderRadius: s, backgroundColor: alpha(c.text, 0.55) }} />)
        : null}
    </View>
  );
}
const STARS: [number, number, number][] = [
  [8, 40, 2], [22, 90, 3], [41, 30, 2], [63, 70, 2], [12, 160, 2], [55, 140, 3], [84, 190, 2], [33, 210, 2], [72, 250, 2], [92, 110, 3],
];

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
export function Button({ label, onPress, v = 'primary', icon, disabled, small, say }: { label: string; onPress?: () => void; v?: BtnVariant; icon?: IconName; disabled?: boolean; small?: boolean; /** What a screen reader says, when the label alone isn't clear. */ say?: string }) {
  const { c } = useTheme();
  const bg = { primary: c.gold, secondary: c.raised, soft: c.raised, ghost: 'transparent', danger: alpha(c.danger, 0.16) }[v];
  const fg: ColorName = v === 'primary' ? 'onGold' : v === 'danger' ? 'danger' : 'text';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={say}
      disabled={disabled}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.btn,
        small && { minHeight: 40, paddingHorizontal: 16, borderRadius: 20 },
        { backgroundColor: bg, opacity: disabled ? 0.5 : 1, transform: [{ translateY: pressed ? 2 : 0 }] },
        v === 'primary' && { borderBottomWidth: pressed ? 1 : 4, borderBottomColor: c.goldDeep },
        v === 'ghost' && { borderWidth: 1.5, borderColor: c.line },
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text v="button" color={fg} style={small ? { fontSize: 14 } : undefined}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Card({ children, style, row, tint: tintColor, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; row?: boolean; tint?: ColorName; onPress?: () => void }) {
  const { c, scheme } = useTheme();
  const box = [
    styles.card,
    tintColor ? { backgroundColor: tint(c[tintColor]) } : { backgroundColor: c.surface, ...shadow(scheme) },
    row && { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
    style,
  ];
  if (onPress)
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [box, pressed && { transform: [{ scale: 0.98 }] }]}>
        {children}
      </Pressable>
    );
  return <View style={box}>{children}</View>;
}

/** A rounded square with an icon on a soft tint: the friendly bullet used everywhere. */
export function IconBox({ name, color = 'gold', size = 40 }: { name: IconName; color?: ColorName; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.34, backgroundColor: tint(c[color]), alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size / 2} color={color} />
    </View>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange?: (v: boolean) => void; label?: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={8}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onChange?.(!value);
      }}
      style={{ width: 50, height: 30, borderRadius: 15, backgroundColor: value ? c.mint : c.raised, borderWidth: value ? 0 : 1.5, borderColor: c.line, justifyContent: 'center' }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', marginLeft: value ? 23 : 2, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 3, elevation: 2 }} />
    </Pressable>
  );
}

export function Row({ icon, iconColor = 'gold', title, sub, right, onPress, value, onToggle }: { icon?: IconName; iconColor?: ColorName; title: string; sub?: string; right?: ReactNode | 'chev'; onPress?: () => void; value?: boolean; onToggle?: (v: boolean) => void }) {
  const press = ({ pressed }: { pressed: boolean }) => pressed && { opacity: 0.7 };
  // A switch inside a button can't be reached with VoiceOver, so they sit side by side.
  if (onPress && onToggle)
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Row icon={icon} iconColor={iconColor} title={title} sub={sub} onPress={onPress} />
        </View>
        <Toggle value={!!value} onChange={onToggle} label={title} />
      </View>
    );
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      {icon ? <IconBox name={icon} color={iconColor} /> : null}
      <View style={{ flex: 1, gap: 1 }}>
        <Text v="bodyBold">{title}</Text>
        {sub ? (
          <Text v="bodyS" color="soft">
            {sub}
          </Text>
        ) : null}
      </View>
      {onToggle ? <Toggle value={!!value} onChange={onToggle} label={title} /> : right === 'chev' ? <Icon name="chevron" size={20} color="soft" /> : right}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={press}>
      {inner}
    </Pressable>
  ) : (
    inner
  );
}

export function RowValue({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Text v="bodyS" color="soft">
        {text}
      </Text>
      <Icon name="chevron" size={18} color="soft" />
    </View>
  );
}

export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress?: () => void; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: on ? c.gold : c.raised, opacity: pressed ? 0.8 : 1 })}
    >
      {icon ? <Icon name={icon} size={16} color={on ? 'onGold' : 'text'} /> : null}
      <Text v="bodyS" color={on ? 'onGold' : 'text'} style={{ fontFamily: 'Manrope_700Bold' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Pill({ label, color = 'gold', icon }: { label: string; color?: ColorName; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: tint(c[color]) }}>
      {icon ? <Icon name={icon} size={13} color={color} /> : null}
      <Text v="tiny" color={color}>
        {label}
      </Text>
    </View>
  );
}

/** Kin's speech bubble. The little tail points down-left towards Kin. */
export function Bubble({ text, maxWidth = 300, tail = 'left' }: { text: string; maxWidth?: number; tail?: 'left' | 'none' }) {
  const { c, scheme } = useTheme();
  const bg = scheme === 'dark' ? c.raised : c.surface;
  return (
    <View style={{ maxWidth }}>
      <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderRadius: 22, backgroundColor: bg, ...shadow(scheme) }}>
        <Text v="bubble">{text}</Text>
      </View>
      {tail === 'left' ? <View style={{ position: 'absolute', bottom: -7, left: 22, width: 16, height: 16, backgroundColor: bg, transform: [{ rotate: '45deg' }], borderRadius: 3 }} /> : null}
    </View>
  );
}

/** A small section heading. Normal case, never shouting. */
export function Label({ children }: { children: string }) {
  return (
    <Text v="label" color="soft" style={{ marginTop: 4 }}>
      {children}
    </Text>
  );
}

/** Round back button, title, and an optional right side (often the stars count). */
export function Header({ title, back = true, right }: { title?: string; back?: boolean; right?: ReactNode }) {
  const t = useT();
  const { c, scheme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, minHeight: 44 }}>
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Back')}
          hitSlop={10}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', ...shadow(scheme, 0.6) }}
        >
          <Icon name="back" size={20} />
        </Pressable>
      ) : null}
      <Text v={back ? 'titleM' : 'titleL'} style={{ flex: 1 }} numberOfLines={1}>
        {title ?? ''}
      </Text>
      {right}
    </View>
  );
}

export function Seg<T extends string>({ options, value, onChange, labels }: { options: readonly T[]; value: T; onChange: (v: T) => void; labels?: Partial<Record<T, string>> }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 20, backgroundColor: c.raised }}>
      {options.map((o) => {
        const on = o === value;
        return (
          <Pressable key={o} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(o)} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 16, backgroundColor: on ? c.gold : 'transparent' }}>
            <Text v="button" color={on ? 'onGold' : 'soft'} style={{ fontSize: 14 }}>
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
        <Text v="bodyS" color="soft">
          {label}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: 20, backgroundColor: c.raised, borderWidth: 1.5, borderColor: c.line }}>
        {icon ? <Icon name={icon} size={18} color="soft" /> : null}
        <TextInput placeholderTextColor={c.soft} accessibilityLabel={label} {...props} style={[{ flex: 1, paddingVertical: 14, color: c.text, fontFamily: 'Manrope_500Medium', fontSize: 15 }, props.style]} />
      </View>
    </View>
  );
}

export function Dots({ count, active }: { count: number; active: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignSelf: 'center' }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ height: 8, width: i === active ? 22 : 8, borderRadius: 4, backgroundColor: i <= active ? c.gold : c.raised }} />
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
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: tint(c.gold), alignItems: 'center', justifyContent: 'center' }}>
            <Text v="tiny" color="gold">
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
    <View style={{ height: 10, borderRadius: 5, backgroundColor: c.raised, overflow: 'hidden' }}>
      <View style={{ height: 10, width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, backgroundColor: c[color], borderRadius: 5 }} />
    </View>
  );
}

/** A friendly tip on a soft tint, with an icon. */
export function Note({ icon, color = 'mint', text }: { icon: IconName; color?: ColorName; text: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 20, backgroundColor: tint(c[color]) }}>
      <Icon name={icon} size={20} color={color} />
      <Text v="bodyS" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

/** Moon stars balance, as a little gold pill. */
export function StarCount({ n, onPress }: { n: number; onPress?: () => void }) {
  const { c, scheme } = useTheme();
  const t = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('{n} moon stars', { n })} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: c.surface, borderWidth: 1.5, borderColor: alpha(c.gold, 0.5), ...shadow(scheme, 0.5) }}>
      <Icon name="star" size={16} color="gold" />
      <Text v="bodyBold" style={{ fontSize: 14 }}>
        {n.toLocaleString()}
      </Text>
    </Pressable>
  );
}

/** A bottom sheet that slides up over a soft scrim. */
export function Sheet({ visible, onClose, children, title }: { visible: boolean; onClose: () => void; children: ReactNode; title?: string }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: c.scrim }} onPress={onClose} />
      <View style={{ backgroundColor: c.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 20, gap: 14 }}>
        <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.line }} />
        {title ? <Text v="titleM">{title}</Text> : null}
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 54, borderRadius: 27, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  card: { borderRadius: radius.card, paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
});
