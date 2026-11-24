import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useFonts } from 'expo-font';
import { Sora_600SemiBold } from '@expo-google-fonts/sora';
import { Manrope_500Medium, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk';
import { Fredoka_500Medium } from '@expo-google-fonts/fredoka';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { useAppReady } from '@/state/ready';
import { useNotificationTaps } from '@/lib/notify';
import { useOverlaySync } from '@/lib/overlay';
import { useKeyboardBackGuard } from '@/lib/keyboard';
import { startLaptopSync } from '@/lib/laptop';
import { useHelperPanel } from '@/lib/helper';

SplashScreen.preventAutoHideAsync().catch(() => {});

export { Oops as ErrorBoundary } from '@/ui/Oops';

function Shell() {
  const { scheme, c } = useTheme();
  useNotificationTaps();
  useOverlaySync();
  useHelperPanel();
  useKeyboardBackGuard();
  useEffect(() => startLaptopSync(), []);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bgBase).catch(() => {});
  }, [c.bgBase]);
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bgBase }, animation: 'fade' }} />
    </>
  );
}

export default function RootLayout() {
  const ready = useAppReady();
  const [loaded, error] = useFonts({ Sora_600SemiBold, Manrope_500Medium, Manrope_700Bold, SpaceGrotesk_500Medium, Fredoka_500Medium });
  useEffect(() => {
    if (ready && (loaded || error)) SplashScreen.hideAsync().catch(() => {});
  }, [ready, loaded, error]);
  if (!ready || (!loaded && !error)) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Shell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
