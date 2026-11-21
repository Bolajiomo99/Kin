import { useEffect } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha } from '@/theme/tokens';

export type Stage = 'egg' | 'hatchling' | 'young' | 'grown';

const pics = {
  hatchling: require('../../assets/pet/hatchling.png'),
  young: require('../../assets/pet/young.png'),
  grown: require('../../assets/pet/grown.png'),
};

function Egg({ size }: { size: number }) {
  return (
    <Svg width={size} height={size * 1.2} viewBox="0 0 100 120">
      <Defs>
        <RadialGradient id="shell" cx="40%" cy="35%" r="70%">
          <Stop offset="0" stopColor="#FFF4D6" />
          <Stop offset="0.6" stopColor="#F5B547" />
          <Stop offset="1" stopColor="#B9761A" />
        </RadialGradient>
      </Defs>
      <Path d="M50 4C24 4 8 48 8 74c0 24 19 42 42 42s42-18 42-42C92 48 76 4 50 4z" fill="url(#shell)" />
      <Path d="M30 40c4-6 8-8 12-6M62 70a10 10 0 0 0 12-8" stroke="#7FD8E6" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.9} />
      <Ellipse cx="38" cy="30" rx="8" ry="12" fill="#fff" opacity={0.35} />
    </Svg>
  );
}

/** The living fox. Floats softly and glows. `sleepy` slows the breathing. */
export function Pet({ stage = 'young', size = 220, sleepy = false, still = false }: { stage?: Stage; size?: number; sleepy?: boolean; still?: boolean }) {
  const { c } = useTheme();
  const y = useSharedValue(0);
  const glow = useSharedValue(0.5);

  useEffect(() => {
    if (still) return;
    const d = sleepy ? 2600 : 1600;
    y.value = withRepeat(withSequence(withTiming(-8, { duration: d, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: d, easing: Easing.inOut(Easing.sin) })), -1);
    glow.value = withRepeat(withTiming(1, { duration: d * 1.5 }), -1, true);
  }, [sleepy, still, y, glow]);

  const float = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const halo = useAnimatedStyle(() => ({ opacity: 0.25 + glow.value * 0.35 }));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="image" accessibilityLabel="Kin, your fox">
      <Animated.View style={[{ position: 'absolute', width: size * 0.9, height: size * 0.9, borderRadius: size, backgroundColor: alpha(c.glow, 0.35), shadowColor: c.gold, shadowOpacity: 0.9, shadowRadius: size / 4 }, halo]} />
      <Animated.View style={float}>
        {stage === 'egg' ? <Egg size={size * 0.55} /> : <Image source={pics[stage]} style={{ width: size, height: size }} contentFit="contain" />}
      </Animated.View>
    </View>
  );
}
