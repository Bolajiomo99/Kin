import { useRef, useState } from 'react';
import { View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Sky } from '@/pet/garden';

/** Once a page scrolls, its words would slide under the clock and battery. This keeps that strip clear. */
export function useClockStrip(color: string) {
  const { top } = useSafeAreaInsets();
  const [on, setOn] = useState(false);
  const was = useRef(false);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const now = e.nativeEvent.contentOffset.y > 6;
    if (now !== was.current) setOn((was.current = now));
  };
  return {
    scroll: { onScroll, scrollEventThrottle: 32 },
    strip: on ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: top, backgroundColor: color }} /> : null,
  };
}

export const isDark = (sky: Sky) => sky === 'night' || sky === 'dusk';

/** A light clock over the evening garden, whatever the theme. */
export function SkyClock({ sky }: { sky: Sky }) {
  return useIsFocused() && isDark(sky) ? <StatusBar style="light" /> : null;
}
