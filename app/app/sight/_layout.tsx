import { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Redirect, Stack, router, usePathname, type ErrorBoundaryProps } from 'expo-router';
import { Accelerometer } from 'expo-sensors';
import { useFonts } from 'expo-font';
import { Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Manrope_600SemiBold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { useSightColors } from '@/ui/sight/garden';
import { useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import '@/lib/naija';
import { fallDetector, shakeDetector, speak, useSight } from '@/lib/sight';

// Kin Sight's frame: its own screens, plus watching for a fall or a hard shake while open.

/** If a screen breaks, silence would leave the person lost, so Kin says so and offers both ways out. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  const t = useT();
  const line = t('Something went wrong on this screen. It is not your fault. Touch the top half to try again, or the bottom half to go home.');
  useEffect(() => speak(line), [line]);
  return (
    <View style={{ flex: 1, backgroundColor: '#2B2466' }}>
      {[
        { label: t('Try again'), go: retry, color: '#FFC35B' },
        { label: t('Go home'), go: () => router.replace('/sight'), color: '#9BE5C3' },
      ].map((b) => (
        <Pressable key={b.label} accessibilityRole="button" accessibilityLabel={b.label} onPress={b.go} style={{ flex: 1, margin: 12, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: b.color }}>
          <Text style={{ fontSize: 32, fontWeight: '800', color: '#1E1A44' }}>{b.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function SightLayout() {
  const c = useSightColors();
  const onboarded = useSettings((s) => s.onboarded);
  const prefs = useSettings((s) => s.sight);
  const path = usePathname();
  // The garden's rounder title font and heavier body font (the rest are loaded by the app).
  const [fontsReady, fontError] = useFonts({ Fredoka_600SemiBold, Fredoka_700Bold, Manrope_600SemiBold, Manrope_800ExtraBold });
  const pathRef = useRef(path);
  pathRef.current = path;

  useEffect(() => {
    useSight.getState().load().catch(() => {});
  }, []);

  useEffect(() => {
    if (!prefs.fallDetect && !prefs.shakeSos) return;
    const fall = fallDetector();
    const shake = shakeDetector();
    let sub: { remove: () => void } | null = null;
    try {
      Accelerometer.setUpdateInterval(50);
      sub = Accelerometer.addListener(({ x, y, z }) => {
        // expo-sensors gives values in g on Android.
        const g = Math.sqrt(x * x + y * y + z * z);
        const now = Date.now();
        if (pathRef.current.startsWith('/sight/sos')) return;
        if (prefs.fallDetect && fall(g, now)) router.push({ pathname: '/sight/sos', params: { kind: 'fall', auto: '1' } });
        else if (prefs.shakeSos && shake(g, now)) router.push({ pathname: '/sight/sos', params: { kind: 'sos', auto: '1' } });
      });
    } catch {
      // No motion sensor on this phone: everything else still has to open.
    }
    return () => sub?.remove();
  }, [prefs.fallDetect, prefs.shakeSos]);

  if (!onboarded) return <Redirect href="/onboarding" />;
  if (!fontsReady && !fontError) return null;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bgBase }, animation: 'fade' }} />;
}

