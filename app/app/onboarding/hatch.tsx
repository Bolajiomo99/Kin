import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { applyDirection } from '@/lib/language';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useT } from '@/i18n';
import { Pet } from '@/pet/Pet';
import { GardenScene } from '@/pet/art';
import { useGarden } from '@/state/garden';
import { usePet } from '@/state/pet';
import { useSettings } from '@/state/settings';
import { say } from '@/lib/voice';
import { Bubble, Button, Dots, Note, Screen } from '@/ui/kit';
import { SkyClock } from '@/ui/ClockStrip';
import { Text } from '@/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';
import { ONBOARD_STEPS } from '@/ui/Onboard';

const TAPS = 3;

export default function Hatch() {
  const t = useT();
  const { c } = useTheme();
  const { userName, kinName, set } = useSettings();
  const hatch = usePet((s) => s.hatch);
  const stars = useGarden((s) => s.stars);
  const [taps, setTaps] = useState(0);
  const wobble = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${wobble.value}deg` }] }));
  const done = taps >= TAPS;
  const line = t('hatched', { user: userName, kin: kinName });

  const tap = () => {
    if (done) return;
    Haptics.impactAsync(taps === TAPS - 1 ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    wobble.value = withSequence(withTiming(-10, { duration: 80 }), withTiming(10, { duration: 120 }), withTiming(0, { duration: 80 }));
    const n = taps + 1;
    setTaps(n);
    if (n >= TAPS) {
      hatch();
      setTimeout(() => say(line), 400);
    }
  };

  return (
    <Screen
      bg={<GardenScene sky={done ? 'dawn' : 'night'} />}
      footer={
        <>
          <Dots count={ONBOARD_STEPS} active={5} />
          {done ? (
            <Button
              label={t('start')}
              onPress={() => {
                set({ onboarded: true });
                // Arabic flips the layout to right-to-left, which needs a quick restart.
                if (!applyDirection()) router.replace('/');
              }}
            />
          ) : null}
        </>
      }
    >
      <View style={{ alignItems: 'center', gap: 20, paddingTop: 56 }}>
        <SkyClock sky={done ? 'dawn' : 'night'} />
        <Text v="display" center style={!done && { color: '#FFF8EC' }}>
          {done ? line : t('hatchTitle')}
        </Text>
        {done ? <Bubble text={t('hatchedSub')} tail="none" /> : null}
        <Pressable onPress={tap} accessibilityLabel={t('hatchTap')}>
          <Animated.View style={style}>
            <Pet stage={done ? 'hatchling' : 'egg'} size={260} mood={done ? 'happy' : 'idle'} />
          </Animated.View>
        </Pressable>
        {done ? (
          <View style={{ alignSelf: 'stretch', borderRadius: 20, backgroundColor: c.surface }}>
            <Note icon="star" color="gold" text={t('A welcome gift: {n} moon stars to make our garden cosy!', { n: stars })} />
          </View>
        ) : null}
        {!done ? (
          <Text v="label" style={{ color: '#FFF8EC' }}>
            {t('hatchTap')} · {TAPS - taps}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}
