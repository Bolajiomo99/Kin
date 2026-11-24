import { Stack } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';

export default function LaptopLayout() {
  const { c } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bgBase }, animation: 'slide_from_right' }} />;
}
