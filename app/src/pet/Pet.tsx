import { useEffect } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, cancelAnimation } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha } from '@/theme/tokens';

export type Stage = 'egg' | 'hatchling' | 'young' | 'grown';
export type PetMood = 'idle' | 'happy' | 'sleepy' | 'listening' | 'thinking' | 'alert' | 'flying';

type Pic = 'idle' | 'sit' | 'stand' | Exclude<PetMood, 'idle'>;

const day: Record<Pic, number> = {
  idle: require('../../assets/pet/idle.webp'),
  sit: require('../../assets/pet/sit.webp'),
  stand: require('../../assets/pet/stand.webp'),
  happy: require('../../assets/pet/happy.webp'),
  sleepy: require('../../assets/pet/sleepy.webp'),
  listening: require('../../assets/pet/listening.webp'),
  thinking: require('../../assets/pet/thinking.webp'),
  alert: require('../../assets/pet/alert.webp'),
  flying: require('../../assets/pet/flying.webp'),
};

// Night pictures carry Kin's own golden glow, for the dark theme.
const night: Record<Pic, number> = {
  idle: require('../../assets/pet/idle-night.webp'),
  sit: require('../../assets/pet/sit-night.webp'),
  stand: require('../../assets/pet/stand-night.webp'),
  happy: require('../../assets/pet/happy-night.webp'),
  sleepy: require('../../assets/pet/sleepy-night.webp'),
  listening: require('../../assets/pet/listening-night.webp'),
  thinking: require('../../assets/pet/thinking-night.webp'),
  alert: require('../../assets/pet/alert-night.webp'),
  flying: require('../../assets/pet/flying-night.webp'),
};

// How Kin sits at each stage when nothing special is going on.
const restPose: Record<Exclude<Stage, 'egg'>, Pic> = { hatchling: 'idle', young: 'sit', grown: 'stand' };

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

/** Pick the picture for a stage and mood. Exported for tests and the overlay bridge. */
export function petPicture(stage: Stage, mood: PetMood = 'idle'): Pic | 'egg' {
  if (stage === 'egg') return 'egg';
  return mood === 'idle' ? restPose[stage] : mood;
}

/**
 * The living fox, drawn from Kin's own pictures.
 * `mood` swaps the picture (happy, sleepy, listening, thinking, alert, flying) and the way Kin moves.
 * `sleepy` is kept as a shortcut for mood="sleepy".
 */
export function Pet({
  stage = 'young',
  size = 220,
  mood = 'idle',
  sleepy = false,
  still = false,
}: {
  stage?: Stage;
  size?: number;
  mood?: PetMood;
  sleepy?: boolean;
  still?: boolean;
}) {
  const { c, scheme } = useTheme();
  const m: PetMood = sleepy ? 'sleepy' : mood;
  const pic = petPicture(stage, m);
  const y = useSharedValue(0);
  const tilt = useSharedValue(0);
  const scale = useSharedValue(1);
  const glow = useSharedValue(0.5);

  useEffect(() => {
    [y, tilt, scale, glow].forEach((v) => cancelAnimation(v));
    y.value = 0;
    tilt.value = 0;
    scale.value = 1;
    if (still) return;
    const ease = Easing.inOut(Easing.sin);
    const loop = (v: typeof y, a: number, b: number, ms: number) =>
      (v.value = withRepeat(withSequence(withTiming(a, { duration: ms, easing: ease }), withTiming(b, { duration: ms, easing: ease })), -1));
    switch (m) {
      case 'happy': // little hops
        y.value = withRepeat(withSequence(withTiming(-16, { duration: 260, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }), withTiming(0, { duration: 500 })), -1);
        break;
      case 'flying': // drifting in the air
        loop(y, -18, 6, 1400);
        loop(tilt, -3, 3, 2100);
        break;
      case 'sleepy': // slow breathing
        loop(scale, 1.025, 1, 2600);
        break;
      case 'listening': // ears up, leaning in
        loop(scale, 1.04, 1, 700);
        break;
      case 'thinking':
        loop(tilt, -2.5, 2.5, 1800);
        loop(y, -5, 0, 1800);
        break;
      case 'alert':
        y.value = withRepeat(withSequence(withTiming(-10, { duration: 160 }), withTiming(0, { duration: 160 }), withTiming(-6, { duration: 140 }), withTiming(0, { duration: 140 }), withTiming(0, { duration: 1400 })), -1);
        break;
      default:
        loop(y, -8, 0, 1600);
    }
    glow.value = withRepeat(withTiming(1, { duration: m === 'sleepy' ? 3900 : 2400 }), -1, true);
  }, [m, still, y, tilt, scale, glow]);

  const move = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { rotate: `${tilt.value}deg` }, { scale: scale.value }] }));
  const halo = useAnimatedStyle(() => ({ opacity: (scheme === 'dark' ? 0.18 : 0.12) + glow.value * 0.2 }));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="image" accessibilityLabel={m === 'sleepy' ? 'Kin is asleep' : `Kin, your fox, ${m === 'idle' ? 'here with you' : m}`}>
      <Animated.View style={[{ position: 'absolute', width: size * 0.8, height: size * 0.8, borderRadius: size, backgroundColor: alpha(c.glow, 0.3), shadowColor: c.gold, shadowOpacity: 0.8, shadowRadius: size / 5 }, halo]} />
      <Animated.View style={move}>
        {pic === 'egg' ? (
          <Egg size={size * 0.55} />
        ) : (
          <Image source={(scheme === 'dark' ? night : day)[pic]} style={{ width: size, height: size }} contentFit="contain" transition={180} />
        )}
      </Animated.View>
    </View>
  );
}
