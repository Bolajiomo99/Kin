import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha, type ColorName } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { buzz, speak } from '@/lib/sight';

/**
 * A big Kin Sight button. One touch says what it is; a second touch within a few seconds
 * (or a double tap with TalkBack) does it, so nothing happens by accident.
 */
let lastTouched: { id: string; at: number } | null = null;

export function SightTile({ id, icon, label, hint, color = 'gold', onPress, wide }: { id: string; icon: IconName; label: string; hint?: string; color?: ColorName; onPress: () => void; wide?: boolean }) {
  const { c } = useTheme();
  const tint = c[color];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={() => {
        const now = Date.now();
        if (lastTouched?.id === id && now - lastTouched.at < 4000) {
          lastTouched = null;
          buzz('ok');
          onPress();
          return;
        }
        lastTouched = { id, at: now };
        buzz();
        speak(`${label}.${hint ? ` ${hint}.` : ''} Tap again to open.`);
      }}
      onLongPress={() => {
        lastTouched = null;
        buzz('ok');
        onPress();
      }}
      style={({ pressed }) => ({
        flexBasis: wide ? '100%' : '47%',
        flexGrow: 1,
        minHeight: 118,
        borderRadius: 24,
        padding: 16,
        justifyContent: 'space-between',
        backgroundColor: pressed ? alpha(tint, 0.3) : alpha(tint, 0.14),
        borderWidth: 2,
        borderColor: alpha(tint, 0.6),
      })}
    >
      <View style={{ width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(tint, 0.22) }}>
        <Icon name={icon} size={28} color={tint} />
      </View>
      <Text v="titleM">{label}</Text>
    </Pressable>
  );
}

/** A big plain answer box that Kin also reads out. */
export function SightAnswer({ text }: { text: string }) {
  const { c } = useTheme();
  if (!text) return null;
  return (
    <Pressable accessibilityRole="text" onPress={() => speak(text)} style={{ backgroundColor: c.bgSurface, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: c.borderSubtle }}>
      <Text v="titleM" style={{ lineHeight: 30 }}>
        {text}
      </Text>
      <Text color="textSecondary" style={{ marginTop: 8 }}>
        Tap to hear it again
      </Text>
    </Pressable>
  );
}
