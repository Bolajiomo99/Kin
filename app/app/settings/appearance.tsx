import { useSettings, type ThemePref } from '@/state/settings';
import { Header, Screen, Seg } from '@/ui/kit';
import { Text } from '@/ui/Text';

export default function Appearance() {
  const { theme, set } = useSettings();
  return (
    <Screen>
      <Header title="Appearance" />
      <Seg<ThemePref> options={['system', 'dark', 'light']} value={theme} onChange={(v) => set({ theme: v })} labels={{ system: 'System', dark: 'Night', light: 'Day' }} />
      <Text color="textSecondary">Night is my favourite: everything glows. System follows your phone.</Text>
    </Screen>
  );
}
