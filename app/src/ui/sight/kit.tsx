import { useRef as useHeldRef } from 'react';
import { useClockStrip } from '@/ui/ClockStrip';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text as RNText, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { buzz, quiet, sayAgain, speak } from '@/lib/sight';
import { lastSpokeAt } from '@/lib/voice';
import { screenReaderOn } from '@/lib/screenReader';
import { useSightTalk } from '@/lib/sightTalk';
import { useSettings } from '@/state/settings';
import { useT } from '@/i18n';
import { gardenFonts as F, toGarden, wordColor, useGarden, type GardenColors, type Tint } from './garden';
import { GIcon, type GIconName } from './icons';

// The Sight Garden parts. Every screen: a calm night garden, "← Back" and "Say again" in the
// same two places, a big title, Kin speaking in a bubble, one main button at the bottom.
// Names match the older kit (Screen, Header, Button, Card, Row…) so screens can switch over
// by changing one import.

// ---------- Text

const type = {
  display: { fontFamily: F.title, fontSize: 36, lineHeight: 42 },
  titleL: { fontFamily: F.title, fontSize: 32, lineHeight: 38 },
  titleM: { fontFamily: F.title, fontSize: 23, lineHeight: 29 },
  titleS: { fontFamily: F.bodyBold, fontSize: 19, lineHeight: 25 },
  body: { fontFamily: F.body, fontSize: 19, lineHeight: 27 },
  bodyS: { fontFamily: F.body, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: F.bodyBold, fontSize: 16, lineHeight: 21 },
  button: { fontFamily: F.title, fontSize: 23, lineHeight: 28 },
  bubble: { fontFamily: F.kin, fontSize: 20, lineHeight: 27 },
  big: { fontFamily: F.titleBold, fontSize: 56, lineHeight: 62 },
} satisfies Record<string, TextStyle>;
export type GType = keyof typeof type;

export function Text({ v = 'body', color, center, style, ...rest }: TextProps & { v?: GType; color?: string; center?: boolean }) {
  const g = useGarden();
  return <RNText maxFontSizeMultiplier={1.6} {...rest} style={[type[v], { color: wordColor(color, g) }, center && { textAlign: 'center' }, style]} />;
}

// ---------- Touch to hear, touch again to open

/**
 * In Kin Sight the first touch says what a button is and the second one uses it, so nothing
 * happens by accident. A long press uses it at once. With TalkBack or VoiceOver on, the phone
 * already works that way, so one activation is enough. Can be switched off in settings.
 */
let lastTouched: { id: string; at: number } | null = null;
export function useTouch(label: string, act: (() => void) | undefined, opts: { direct?: boolean; hint?: string } = {}) {
  const id = useId();
  const t = useT();
  const mode = useSettings((s) => s.mode);
  const twice = useSettings((s) => s.sight.touchTwice);
  const go = () => {
    lastTouched = null;
    buzz('ok');
    act?.();
  };
  const onPress = () => {
    if (opts.direct || mode !== 'sight' || twice === false || screenReaderOn()) return go();
    const now = Date.now();
    if (lastTouched?.id === id && now - lastTouched.at < 6000) return go();
    lastTouched = { id, at: now };
    buzz();
    speak(`${label}. ${opts.hint ?? t('Touch again to open.')}`);
  };
  // A long press waits for the finger to lift. If the button went away under the finger, the
  // phone would lose the next touch.
  const held = useHeldRef(false);
  if (opts.direct) return { onPress };
  return {
    onPress,
    onLongPress: () => {
      held.current = true;
      buzz('ok');
    },
    onPressOut: () => {
      if (!held.current) return;
      held.current = false;
      lastTouched = null;
      act?.();
    },
  };
}

// ---------- Kin

const ART = {
  happy: require('../../../assets/pet/happy.webp'),
  idle: require('../../../assets/pet/idle.webp'),
  listening: require('../../../assets/pet/listening.webp'),
  thinking: require('../../../assets/pet/thinking.webp'),
  alert: require('../../../assets/pet/alert.webp'),
  sleepy: require('../../../assets/pet/sleepy.webp'),
  flying: require('../../../assets/pet/flying.webp'),
} as const;
export type KinMood = keyof typeof ART;

/** Kin's round face. Decorative: screen readers skip it, Kin's words carry the meaning. */
export function Kin({ mood = 'happy', size = 58, ring = 'mint' }: { mood?: KinMood; size?: number; ring?: Tint }) {
  const g = useGarden();
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        { width: size, height: size, borderRadius: size / 2, borderWidth: size > 100 ? 6 : 3, borderColor: g[ring], backgroundColor: '#FFE3B0', overflow: 'hidden' },
      ]}
    >
      <Image source={ART[mood]} style={{ width: '100%', height: '100%' }} contentFit="cover" />
    </View>
  );
}

export function KinBig({ mood = 'happy', size = 170, ring = 'gold' }: { mood?: KinMood; size?: number; ring?: Tint }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 6 }}>
      <Kin mood={mood} size={size} ring={ring} />
    </View>
  );
}

/** Kin talking: a cream bubble that is read aloud when touched. */
export function KinSays({ text, mood = 'happy', ring = 'mint' }: { text: string; mood?: KinMood; ring?: Tint }) {
  const g = useGarden();
  if (!text) return null;
  return (
    <Pressable accessibilityRole="text" accessibilityLabel={`Kin says: ${text}`} accessibilityHint="Touch to hear it again" onPress={() => speak(text)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
      <Kin mood={mood} ring={ring} />
      <View style={{ flex: 1, backgroundColor: g.bubble, paddingHorizontal: 16, paddingVertical: 14, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomRightRadius: 24, borderBottomLeftRadius: 6, borderWidth: g.day ? 1.5 : 0, borderColor: g.cardLine }}>
        <Text v="bubble" color={g.bubbleText}>
          “{text}”
        </Text>
      </View>
    </Pressable>
  );
}

/** The older answer box, now a Kin bubble. */
export const SightAnswer = ({ text }: { text: string }) => <KinSays text={text} />;

// ---------- The garden behind every screen

const STARS: [number, number, number][] = [
  [0.38, 0.03, 2],
  [0.52, 0.05, 1.6],
  [0.63, 0.02, 1.8],
  [0.96, 0.23, 1.8],
  [0.02, 0.39, 1.6],
  [0.97, 0.57, 1.6],
  [0.26, 0.04, 1.4],
];

function Backdrop({ g }: { g: GardenColors }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
      <LinearGradient colors={[g.bg1, g.bg2]} style={{ position: 'absolute', inset: 0 }} />
      {STARS.map(([x, y, r], i) => (
        <View key={i} style={{ position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: g.star }} />
      ))}
      <View style={{ position: 'absolute', bottom: -170, left: '-45%', width: '190%', height: 300, borderRadius: 400, backgroundColor: g.hill }} />
      <View style={{ position: 'absolute', bottom: -190, left: '-10%', width: '160%', height: 260, borderRadius: 400, backgroundColor: g.hill2 }} />
      {[
        [0.15, 0.06],
        [0.77, 0.08],
        [0.51, 0.03],
        [0.87, 0.02],
      ].map(([x, y], i) => (
        <View key={`f${i}`} style={{ position: 'absolute', left: `${x * 100}%`, bottom: `${y * 100}%`, width: 6, height: 6, borderRadius: 3, backgroundColor: g.firefly, shadowColor: g.firefly, shadowOpacity: 0.9, shadowRadius: 8, elevation: 4 }} />
      ))}
    </View>
  );
}

/** Hold to talk, on every Kin Sight screen that has no talk button of its own. Kin's answer shows above it. */
function TalkFooter({ talk }: { talk: ReturnType<typeof useSightTalk> }) {
  const said = talk.partial || talk.answer;
  return (
    <>
      {said ? (
        <ScrollView style={{ maxHeight: 220, flexGrow: 0 }}>
          <KinSays text={said} mood={talk.listening ? 'listening' : 'happy'} />
        </ScrollView>
      ) : null}
      <TalkBar listening={talk.listening} thinking={talk.thinking} onStart={talk.start} onStop={talk.stop} />
    </>
  );
}

type ScreenProps = { children: ReactNode; scroll?: boolean; footer?: ReactNode; style?: StyleProp<ViewStyle>; padTop?: boolean; talk?: boolean };

/** Pass talk={false} where holding to talk would get in the way (SOS, games, the face check). */
export function Screen({ talk = true, footer, ...rest }: ScreenProps) {
  const sight = useSettings((s) => s.mode === 'sight' && s.onboarded);
  return sight && talk && !footer ? <TalkScreen {...rest} /> : <Frame footer={footer} {...rest} />;
}

function TalkScreen(props: ScreenProps) {
  const talk = useSightTalk();
  return <Frame {...props} footer={<TalkFooter talk={talk} />} hold={talk} />;
}

function Frame({ children, scroll = true, footer, style, padTop = true, hold }: ScreenProps & { hold?: ReturnType<typeof useSightTalk> }) {
  const g = useGarden();
  const insets = useSafeAreaInsets();
  const clock = useClockStrip(g.bg1);
  const box: StyleProp<ViewStyle> = [{ paddingHorizontal: 22, paddingTop: padTop ? insets.top + 10 : 10, paddingBottom: 24, gap: 16 }, scroll && { flexGrow: 1 }, style];
  // Holding any empty part of the screen talks to Kin too, so nobody has to find the bar.
  const body = hold ? (
    <Pressable
      accessible={false}
      style={box}
      delayLongPress={450}
      onLongPress={() => {
        quiet();
        buzz();
        hold.start();
      }}
      onPressOut={() => hold.listening && hold.stop()}
    >
      {children}
    </Pressable>
  ) : (
    <View style={box}>{children}</View>
  );
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: g.bg1 }}>
      <Backdrop g={g} />
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }} {...clock.scroll}>
          {body}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{body}</View>
      )}
      {footer ? <View style={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 18, gap: 12 }}>{footer}</View> : null}
      {clock.strip}
    </KeyboardAvoidingView>
  );
}

// ---------- Small pieces

export function Pill({ label, color = 'mint', solid = true, onPress, accessibilityLabel }: { label: string; color?: Tint | 'outline' | 'soft'; solid?: boolean; onPress?: () => void; accessibilityLabel?: string }) {
  const g = useGarden();
  const outline = color === 'outline' || color === 'soft' || !solid;
  const line = color === 'soft' ? g.softPill : color === 'outline' ? g.outline : g[color as Tint];
  const inner = (
    <View style={{ alignSelf: 'flex-start', minHeight: onPress ? 48 : undefined, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 24, backgroundColor: outline ? 'transparent' : line, borderWidth: outline ? 2 : 0, borderColor: line }}>
      <Text v="label" color={outline ? line : g.ink}>
        {label}
      </Text>
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} hitSlop={8} onPress={onPress}>
      {inner}
    </Pressable>
  ) : (
    inner
  );
}

export function Header({ title, back = true, right, sub, eyebrow, eyebrowColor = 'mint' }: { title?: string; back?: boolean; right?: ReactNode; sub?: string; eyebrow?: string; eyebrowColor?: Tint }) {
  const t = useT();
  // No screen opens in silence: if it had nothing of its own to say, Kin says where you are.
  const heading = [title, sub].filter(Boolean).join('. ');
  useEffect(() => {
    if (!title || useSettings.getState().mode !== 'sight') return;
    const opened = Date.now();
    const id = setTimeout(() => lastSpokeAt() < opened - 300 && speak(heading), 1100);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        {back ? (
          <Pill
            label={`←  ${t('Back')}`}
            accessibilityLabel={t('Back')}
            color="outline"
            onPress={() => {
              quiet();
              router.canGoBack() ? router.back() : router.replace('/sight');
            }}
          />
        ) : (
          <View />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {right}
          <Pill label={t('Say again')} color="soft" onPress={() => sayAgain(title)} />
        </View>
      </View>
      {eyebrow ? <Pill label={eyebrow} color={eyebrowColor} /> : null}
      {title ? (
        <Text v="titleL" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {sub ? <Text color="muted">{sub}</Text> : null}
    </View>
  );
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
/** A 72px pill. Primary is gold, danger is coral, the rest are outlined. */
export function Button({ label, onPress, v = 'primary', icon, disabled, hint, direct }: { label: string; onPress?: () => void; v?: BtnVariant; icon?: GIconName | string; disabled?: boolean; hint?: string; /** Works on the first touch, without saying its name first. */ direct?: boolean }) {
  const g = useGarden();
  const t = useT();
  // Talk buttons answer to one touch: Kin's own voice would talk over the person.
  const touch = useTouch(label, onPress, { direct: direct || icon === 'mic', hint: hint ? `${hint}. ${t('Touch again to do it.')}` : t('Touch again to do it.') });
  // A greyed-out button still says its name in Kin Sight; silence would feel like a broken screen.
  const sight = useSettings((x) => x.mode === 'sight');
  const filled = v === 'primary' || v === 'danger';
  const bg = v === 'primary' ? g.gold : v === 'danger' ? g.coral : 'transparent';
  const shade = v === 'primary' ? '#B8862A' : '#B0443D';
  const fg = filled ? g.ink : g.text;
  const ic = mapIcon(icon);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled }}
      accessibilityLabel={label}
      disabled={disabled && !sight}
      onPress={() => (disabled ? speak(`${label}. ${t('Not ready yet.')}`) : touch.onPress())}
      onLongPress={disabled ? undefined : touch.onLongPress}
      onPressOut={disabled ? undefined : touch.onPressOut}
      style={({ pressed }) => ({
        minHeight: 72,
        borderRadius: 36,
        paddingHorizontal: 22,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        backgroundColor: bg,
        borderWidth: filled ? 0 : 2.5,
        borderColor: g.outline,
        opacity: disabled ? 0.45 : 1,
        transform: [{ translateY: pressed && filled ? 4 : 0 }],
        boxShadow: filled && !pressed ? `0px 5px 0px ${shade}` : undefined,
      })}
    >
      {ic ? <GIcon name={ic} color={fg} size={26} /> : null}
      <Text v="button" color={fg} center>
        {label}
      </Text>
    </Pressable>
  );
}

/** A pebble card. `selected` gives it the gold ring. */
export function Card({ children, style, row, tint, selected, ...rest }: ViewProps & { children: ReactNode; style?: StyleProp<ViewStyle>; row?: boolean; tint?: string; selected?: boolean }) {
  const g = useGarden();
  const tone = tint ? toGarden(tint, g) : null;
  return (
    <View
      {...rest}
      style={[
        { borderRadius: 28, padding: 20, gap: 12, backgroundColor: selected ? g.cardOn : g.card, borderWidth: selected ? 4 : 1.5, borderColor: selected ? g.gold : tone ?? g.cardLine },
        row && { flexDirection: 'row', alignItems: 'center', gap: 14 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** A rounded colour square holding an icon. */
export function Blob({ icon, tint = 'lav', size = 56 }: { icon: GIconName; tint?: Tint; size?: number }) {
  const g = useGarden();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.34, backgroundColor: g[tint], alignItems: 'center', justifyContent: 'center' }}>
      <GIcon name={icon} color={g.ink} size={Math.round(size * 0.52)} />
    </View>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange?: (v: boolean) => void; label?: string }) {
  const g = useGarden();
  const t = useT();
  const touch = useTouch(`${label ?? ''} ${value ? t('is on') : t('is off')}`.trim(), () => onChange?.(!value), { hint: t('Touch again to change it.') });
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={10}
      {...touch}
      style={{ width: 64, height: 38, borderRadius: 19, backgroundColor: value ? g.mint : 'transparent', borderWidth: 2.5, borderColor: value ? g.mint : g.muted, justifyContent: 'center' }}
    >
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: value ? g.ink : g.muted, marginLeft: value ? 29 : 3 }} />
    </Pressable>
  );
}

const OLD_ICONS: Record<string, GIconName> = { file: 'book', sun: 'sun', heart: 'heart', wallet: 'wallet', eye: 'eye', send: 'send', pin: 'pin', shield: 'shield', laptop: 'laptop', user: 'user', phone: 'phone', chat: 'chat', sliders: 'gear', mic: 'mic', check: 'check', camera: 'camera', search: 'search', lock: 'lock', key: 'lock', volume: 'volume', trash: 'trash', plus: 'plus', bulb: 'bulb', sos: 'alert', alert: 'alert', moon: 'moon', star: 'star', clock: 'clock', mail: 'mail', calendar: 'cal', play: 'play', x: 'x', edit: 'doc', globe: 'pin', bell: 'bell', zap: 'bolt', undo: 'left', back: 'left', chevron: 'right' };
function mapIcon(name?: string): GIconName | undefined {
  if (!name) return undefined;
  return (OLD_ICONS[name] ?? name) as GIconName;
}

export function Row({ icon, iconColor = 'lav', title, sub, right, onPress, value, onToggle }: { icon?: GIconName | string; iconColor?: string; title: string; sub?: string; right?: ReactNode | 'chev'; onPress?: () => void; value?: boolean; onToggle?: (v: boolean) => void }) {
  const g = useGarden();
  const tint = (['gold', 'peach', 'mint', 'sky', 'lav', 'pink', 'coral'].includes(iconColor) ? iconColor : ({ success: 'mint', danger: 'coral', warning: 'peach', moon: 'sky', gold: 'gold' } as Record<string, Tint>)[iconColor] ?? 'lav') as Tint;
  const ic = mapIcon(icon);
  const touch = useTouch(sub ? `${title}. ${sub}` : title, onPress);
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 8 }}>
      {ic ? <Blob icon={ic} tint={tint} size={48} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text v="titleS">{title}</Text>
        {sub ? (
          <Text v="bodyS" color="muted">
            {sub}
          </Text>
        ) : null}
      </View>
      {onToggle ? <Toggle value={!!value} onChange={onToggle} label={title} /> : right === 'chev' ? <GIcon name="right" color={g.muted} size={24} /> : right}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={sub ? `${title}. ${sub}` : title} {...touch}>
      {inner}
    </Pressable>
  ) : (
    inner
  );
}

/** Label on the left, value on the right; the value can be a coloured pill. */
export function Rows({ items }: { items: [string, string, Tint?][] }) {
  return (
    <Card>
      {items.map(([l, v, tint]) => (
        <View key={l} accessible accessibilityLabel={`${l}: ${v}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36 }}>
          <Text color="muted" style={{ flex: 1 }}>
            {l}
          </Text>
          {tint ? <Pill label={v} color={tint} /> : <Text v="titleS" style={{ textAlign: 'right', flexShrink: 1 }}>{v}</Text>}
        </View>
      ))}
    </Card>
  );
}

export function Input({ label, icon, ...props }: TextInputProps & { label?: string; icon?: string }) {
  const g = useGarden();
  const ic = mapIcon(icon);
  return (
    <View style={{ gap: 8 }}>
      {label ? <Text v="label" color="muted">{label}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, minHeight: 64, borderRadius: 24, backgroundColor: g.card, borderWidth: 2, borderColor: g.cardLine }}>
        {ic ? <GIcon name={ic} color={g.muted} size={24} /> : null}
        <TextInput accessibilityLabel={label} placeholderTextColor={g.muted} {...props} style={[{ flex: 1, paddingVertical: 16, color: g.text, fontFamily: F.body, fontSize: 19 }, props.style]} />
      </View>
    </View>
  );
}

export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress?: () => void; icon?: string }) {
  const g = useGarden();
  const ic = mapIcon(icon);
  const t = useT();
  const touch = useTouch(on ? `${label}, ${t('chosen')}` : label, onPress, { hint: t('Touch again to choose.') });
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} {...touch} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 18, borderRadius: 24, backgroundColor: on ? g.gold : 'transparent', borderWidth: 2, borderColor: on ? g.gold : g.lav }}>
      {ic ? <GIcon name={ic} color={on ? g.ink : g.lav} size={20} /> : null}
      <Text v="label" color={on ? g.ink : g.lav}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Label({ children }: { children: string }) {
  return (
    <Text v="label" color="lav">
      {children}
    </Text>
  );
}

function SegItem({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const g = useGarden();
  const t = useT();
  const touch = useTouch(on ? `${label}, ${t('chosen')}` : label, onPress, { hint: t('Touch again to choose.') });
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} {...touch} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 'auto', paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', minHeight: 52, borderRadius: 24, backgroundColor: on ? g.gold : 'transparent' }}>
      <Text v="label" color={on ? g.ink : g.muted} style={{ textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Seg<T extends string>({ options, value, onChange, labels }: { options: readonly T[]; value: T; onChange: (v: T) => void; labels?: Partial<Record<T, string>> }) {
  const g = useGarden();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 6, padding: 6, borderRadius: 30, backgroundColor: g.card }}>
      {options.map((o) => (
        <SegItem key={o} label={labels?.[o] ?? o} on={o === value} onPress={() => onChange(o)} />
      ))}
    </View>
  );
}

/** A choice card: colour blob, title and a short line. */
export function Option({ title, sub, tint = 'lav', icon = 'star', selected, onPress }: { title: string; sub?: string; tint?: Tint; icon?: GIconName; selected?: boolean; onPress?: () => void }) {
  const g = useGarden();
  const touch = useTouch(sub ? `${title}. ${sub}` : title, onPress);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={sub ? `${title}. ${sub}` : title}
      {...touch}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 18, borderRadius: 28, backgroundColor: selected ? g.cardOn : g.card, borderWidth: selected ? 4 : 1.5, borderColor: selected ? g.gold : g.cardLine }}
    >
      <Blob icon={icon} tint={tint} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text v="titleM">{title}</Text>
        {sub ? <Text v="bodyS" color="muted">{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

/** A big colour tile. */
export function Tile({ icon, label, sub, tint = 'gold', onPress, wide, height = 104 }: { id: string; icon: GIconName; label: string; sub?: string; tint?: Tint; onPress: () => void; wide?: boolean; height?: number }) {
  const g = useGarden();
  const touch = useTouch(sub ? `${label}. ${sub}` : label, onPress);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={sub}
      {...touch}
      style={({ pressed }) => ({ flexBasis: wide ? '100%' : '46%', flexGrow: 1, minHeight: height, borderRadius: 30, paddingHorizontal: 18, paddingVertical: 16, justifyContent: 'flex-end', gap: 6, backgroundColor: g[tint], opacity: pressed ? 0.85 : 1 })}
    >
      <GIcon name={icon} color={g.ink} size={30} />
      <Text v="titleM" color={g.ink}>
        {label}
      </Text>
      {sub ? (
        <Text v="label" color={g.ink}>
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function Tiles({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{children}</View>;
}

/** The older SightTile, drawn as a garden tile. */
export function SightTile({ id, icon, label, hint, color = 'gold', onPress, wide }: { id: string; icon: string; label: string; hint?: string; color?: string; onPress: () => void; wide?: boolean }) {
  const tint = ({ danger: 'coral', success: 'mint', moon: 'sky', warning: 'peach', gold: 'gold' } as Record<string, Tint>)[color] ?? 'lav';
  return <Tile id={id} icon={mapIcon(icon) ?? 'star'} label={label} sub={hint} tint={tint} onPress={onPress} wide={wide} />;
}

export function SosButton({ onPress, label = 'SOS · Get help' }: { onPress: () => void; label?: string }) {
  const g = useGarden();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Tells your people where you are"
      onPress={() => {
        buzz('warn');
        onPress();
      }}
      style={({ pressed }) => ({ minHeight: 72, borderRadius: 38, backgroundColor: g.coral, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, transform: [{ translateY: pressed ? 4 : 0 }], boxShadow: pressed ? undefined : '0px 5px 0px #B0443D' })}
    >
      <GIcon name="alert" color={g.ink} size={28} />
      <Text v="button" color={g.ink}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Hero({ big, small, tint = 'gold', eyebrow }: { big: string; small?: string; tint?: Tint; eyebrow?: string }) {
  const g = useGarden();
  return (
    <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 26 }}>
      {eyebrow ? <Text v="label" color="lav" center>{eyebrow}</Text> : null}
      <Text v="big" color={g[tint]} center style={big.length > 9 ? { fontSize: 40, lineHeight: 46 } : undefined}>
        {big}
      </Text>
      {small ? <Text color="muted" center>{small}</Text> : null}
    </Card>
  );
}

export function Quote({ label, text, tint = 'lav' }: { label?: string; text: string; tint?: Tint }) {
  const g = useGarden();
  return (
    <Card style={{ gap: 8 }}>
      {label ? <Text v="label" color={g[tint]}>{label}</Text> : null}
      <Text v="titleS" style={{ fontSize: 21, lineHeight: 29 }}>
        {text}
      </Text>
    </Card>
  );
}

export function Steps({ items }: { items: [string, string, Tint?][] | string[] }) {
  const list = (items as (string | [string, string, Tint?])[]).map((x, i) => (typeof x === 'string' ? ([String(i + 1), x, 'mint'] as [string, string, Tint]) : x));
  return (
    <Card>
      {list.map(([when, what, tint]) => (
        <View key={`${when}${what}`} accessible accessibilityLabel={`${when}: ${what}`} style={{ flexDirection: when.length > 12 ? 'column' : 'row', alignItems: when.length > 12 ? 'flex-start' : 'center', columnGap: 14, rowGap: 6 }}>
          <Pill label={when} color={tint ?? 'mint'} />
          <Text v="titleS" style={when.length > 12 ? undefined : { flex: 1 }}>
            {what}
          </Text>
        </View>
      ))}
    </Card>
  );
}

export function Meter({ pct, label, tint = 'mint' }: { pct: number; label: string; tint?: Tint }) {
  const g = useGarden();
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <Card accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: p }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text color="muted" style={{ flex: 1 }}>
          {label}
        </Text>
        <Text v="titleL" color={g[tint]}>
          {p}%
        </Text>
      </View>
      <View style={{ height: 18, borderRadius: 9, backgroundColor: g.day ? '#EDE6FF' : 'rgba(255,255,255,0.14)', overflow: 'hidden' }}>
        <View style={{ height: 18, width: `${Math.max(6, p)}%`, borderRadius: 9, backgroundColor: g[tint] }} />
      </View>
    </Card>
  );
}
export const ProgressBar = ({ value, color = 'mint' }: { value: number; color?: string }) => <Meter pct={value * 100} label="" tint={(color === 'gold' ? 'gold' : 'mint') as Tint} />;

export function Dots({ cur, total }: { cur: number; total: number }) {
  const g = useGarden();
  return (
    <View accessible accessibilityLabel={`Step ${cur} of ${total}`} style={{ flexDirection: 'row', gap: 8 }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ height: 12, width: i + 1 === cur ? 34 : 12, borderRadius: 6, backgroundColor: i < cur ? g.gold : g.day ? '#D9CFF0' : 'rgba(255,255,255,0.25)' }} />
      ))}
    </View>
  );
}

const WAVE = [20, 46, 80, 58, 104, 70, 40, 90, 62, 30, 52, 22];
/** A sound wave; it breathes while `level` changes (0..1). */
export function Wave({ level = 1 }: { level?: number }) {
  const g = useGarden();
  const cols = [g.mint, g.lav, g.gold];
  return (
    <View accessible={false} style={{ height: 120, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
      {WAVE.map((h, i) => (
        <View key={i} style={{ width: 12, height: Math.max(12, h * (0.35 + 0.65 * level)), borderRadius: 6, backgroundColor: cols[i % 3] }} />
      ))}
    </View>
  );
}

/** Today-with-Kin card: a gift with a gold outline. */
export function Gift({ title, sub, tint = 'gold', icon = 'gift', onPress }: { title: string; sub?: string; tint?: Tint; icon?: GIconName; onPress?: () => void }) {
  const g = useGarden();
  const touch = useTouch(sub ? `${title}. ${sub}` : title, onPress);
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 26, borderWidth: 2, borderColor: g.gold, backgroundColor: g.day ? '#FFF9EC' : 'rgba(255,246,232,0.1)' }}>
      <Blob icon={icon} tint={tint} size={48} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text v="titleM" style={{ fontSize: 21 }}>
          {title}
        </Text>
        {sub ? <Text v="label" color="gold">{sub}</Text> : null}
      </View>
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={sub ? `${title}. ${sub}` : title} {...touch}>
      {inner}
    </Pressable>
  ) : (
    inner
  );
}

/** "Hold anywhere to talk": Kin listens while the bar is held. */
export function TalkBar({ listening, thinking, onStart, onStop, idleLabel = 'Hold anywhere to talk' }: { listening: boolean; thinking?: boolean; onStart: () => void; onStop: () => void; idleLabel?: string }) {
  const g = useGarden();
  const t = useT();
  const label = listening ? t('Listening… let go when done') : thinking ? t('Thinking…') : t(idleLabel);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={screenReaderOn() ? t('Starts listening. Activate again when you finish.') : t('Hold to talk to Kin')}
      // Holding is hard with TalkBack or VoiceOver, so there one activation starts and the next one stops.
      onPress={() => {
        if (!screenReaderOn()) return;
        if (listening) return onStop();
        quiet();
        buzz();
        onStart();
      }}
      onPressIn={() => {
        if (screenReaderOn()) return;
        quiet();
        buzz();
        onStart();
      }}
      onPressOut={() => !screenReaderOn() && listening && onStop()}
      style={{ minHeight: 76, borderRadius: 38, paddingLeft: 10, paddingRight: 20, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: listening ? g.mint : g.day ? '#FFFFFF' : 'rgba(255,246,232,0.12)', borderWidth: 2, borderColor: g.lav }}
    >
      <Kin size={54} ring="gold" mood={listening ? 'listening' : thinking ? 'thinking' : 'happy'} />
      <Text v="titleM" color={listening ? g.ink : g.text} style={{ flex: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The crescent moon on home screens. */
export function Moon({ size = 64 }: { size?: number }) {
  const g = useGarden();
  return (
    <View accessible={false} style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', inset: 0, borderRadius: size / 2, backgroundColor: g.gold, opacity: 0.18 }} />
      <View style={{ position: 'absolute', left: size * 0.07, top: size * 0.07, width: size * 0.86, height: size * 0.86, borderRadius: size, backgroundColor: '#FFF1C9', overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: size * 0.27, top: -size * 0.09, width: size * 0.72, height: size * 0.72, borderRadius: size, backgroundColor: g.bg1 }} />
      </View>
    </View>
  );
}

/** A big square pad for games and tap answers. */
export function Pad({ label, sub, icon, tint, onPress, height = 150 }: { label: string; sub?: string; icon: GIconName; tint: Tint; onPress: () => void; height?: number }) {
  const g = useGarden();
  const lock = useRef(false);
  const [down, setDown] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={sub}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      onPress={() => {
        if (lock.current) return;
        lock.current = true;
        setTimeout(() => (lock.current = false), 120);
        onPress();
      }}
      style={{ flex: 1, minHeight: height, borderRadius: 30, padding: 18, justifyContent: 'flex-end', gap: 6, backgroundColor: g[tint], opacity: down ? 0.8 : 1 }}
    >
      <GIcon name={icon} color={g.ink} size={34} />
      <Text v="titleM" color={g.ink}>
        {label}
      </Text>
      {sub ? <Text v="label" color={g.ink}>{sub}</Text> : null}
    </Pressable>
  );
}

export { GIcon, type GIconName } from './icons';
export { useGarden, type Tint } from './garden';
