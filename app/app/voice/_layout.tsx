import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Manrope_600SemiBold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { useSightColors } from '@/ui/sight/garden';

// "Your voice" lives in both Kin and Kin Sight, so it has its own frame with the garden fonts.
export default function VoiceLayout() {
  const c = useSightColors();
  const [ready, err] = useFonts({ Fredoka_600SemiBold, Fredoka_700Bold, Manrope_600SemiBold, Manrope_800ExtraBold });
  if (!ready && !err) return null;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'fade' }} />;
}
