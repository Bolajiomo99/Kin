import { Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { shadow, type ColorName } from '@/theme/tokens';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';

/** A round need bubble: a soft ring that fills up, an icon in the middle and a word under it. */
export function NeedBubble({ icon, label, value, color, onPress, hint }: { icon: IconName; label: string; value: number; color: ColorName; onPress?: () => void; hint?: string }) {
  const { c, scheme } = useTheme();
  const size = 60;
  const r = 26;
  const len = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value / 100));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${Math.round(v * 100)}%`}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => ({ alignItems: 'center', gap: 4, transform: [{ scale: pressed ? 0.94 : 1 }] })}
    >
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', ...shadow(scheme) }}>
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.raised} strokeWidth={5} fill="none" />
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={c[color]} strokeWidth={5} fill="none" strokeLinecap="round" strokeDasharray={`${len * v} ${len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        </Svg>
        <Icon name={icon} size={22} color={color} />
      </View>
      <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: c.glass }}>
        <Text v="tiny">{label}</Text>
      </View>
    </Pressable>
  );
}
