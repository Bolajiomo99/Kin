import { useEffect, useRef } from 'react';
import { Redirect, Stack, router, usePathname } from 'expo-router';
import { Accelerometer } from 'expo-sensors';
import { useSightColors } from '@/ui/sight/garden';
import { useSettings } from '@/state/settings';
import { fallDetector, shakeDetector, useSight } from '@/lib/sight';

// Kin Sight's frame: its own screens, plus watching for a fall or a hard shake while open.


export default function SightLayout() {
  const c = useSightColors();
  const onboarded = useSettings((s) => s.onboarded);
  const prefs = useSettings((s) => s.sight);
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;

  useEffect(() => {
    useSight.getState().load().catch(() => {});
  }, []);

  useEffect(() => {
    if (!prefs.fallDetect && !prefs.shakeSos) return;
    const fall = fallDetector();
    const shake = shakeDetector();
    Accelerometer.setUpdateInterval(50);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      // expo-sensors gives values in g on Android.
      const g = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();
      if (pathRef.current.startsWith('/sight/sos')) return;
      if (prefs.fallDetect && fall(g, now)) router.push({ pathname: '/sight/sos', params: { kind: 'fall', auto: '1' } });
      else if (prefs.shakeSos && shake(g, now)) router.push({ pathname: '/sight/sos', params: { kind: 'sos', auto: '1' } });
    });
    return () => sub.remove();
  }, [prefs.fallDetect, prefs.shakeSos]);

  if (!onboarded) return <Redirect href="/onboarding" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bgBase }, animation: 'fade' }} />;
}

