import { useEffect, useRef, useState } from 'react';
import { View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { create } from 'zustand';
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

/** True while the page on show has a dark sky behind the clock. The app shell colours the clock from it. */
export const useNight = create<{ night: boolean }>(() => ({ night: false }));

/** A light clock over the evening garden, whatever the theme. */
export function SkyClock({ sky }: { sky: Sky }) {
  const on = useIsFocused() && isDark(sky);
  useEffect(() => {
    if (!on) return;
    useNight.setState({ night: true });
    return () => useNight.setState({ night: false });
  }, [on]);
  return null;
}
