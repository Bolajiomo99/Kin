import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useFonts } from 'expo-font';
import { Manrope_500Medium, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { Fredoka_500Medium, Fredoka_600SemiBold } from '@expo-google-fonts/fredoka';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { useAppReady } from '@/state/ready';
import { useNotificationTaps } from '@/lib/notify';
import { useOverlaySync } from '@/lib/overlay';
import { useKeyboardBackGuard } from '@/lib/keyboard';
import { startLaptopSync } from '@/lib/laptop';
import { useHelperPanel } from '@/lib/helper';
import { useIphone } from '@/lib/iphone';
import { LockCover, useCovered } from '@/ui/LockCover';
import { useSelfUpdate } from '@/lib/update';
import { useNight } from '@/ui/ClockStrip';
import { UpdatePopup } from '@/ui/UpdateCard';

SplashScreen.preventAutoHideAsync().catch(() => {});

export { Oops as ErrorBoundary } from '@/ui/Oops';

function Shell() {
  const { scheme, c } = useTheme();
  const night = useNight((s) => s.night);
  useNotificationTaps();
  useOverlaySync();
  useHelperPanel();
  useIphone();
  useSelfUpdate();
  useKeyboardBackGuard();
  const covered = useCovered();
  useEffect(() => startLaptopSync(), []);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bgBase).catch(() => {});
  }, [c.bgBase]);
  // On iPhone the page decides the clock's colour, not StatusBar.
  const clock = scheme === 'dark' || night ? 'light' : 'dark';
  return (
    <>
      <StatusBar style={clock} />
      <View style={{ flex: 1 }} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bgBase }, animation: 'fade', ...(Platform.OS === 'ios' && { statusBarStyle: clock }) }}>
          <Stack.Screen name="hey" dangerouslySingular />
        </Stack>
        <UpdatePopup />
      </View>
      {covered ? <LockCover /> : null}
    </>
  );
}

export default function RootLayout() {
  const ready = useAppReady();
  const [loaded, error] = useFonts({ Fredoka_500Medium, Fredoka_600SemiBold, Manrope_500Medium, Manrope_700Bold, Manrope_800ExtraBold });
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
