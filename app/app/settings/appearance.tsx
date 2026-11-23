import { useSettings, type ThemePref } from '@/state/settings';
import { Header, Screen, Seg } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

export default function Appearance() {
  const t = useT();
  const { theme, set } = useSettings();
  return (
    <Screen>
      <Header title={t('Appearance')} />
      <Seg<ThemePref> options={['system', 'dark', 'light']} value={theme} onChange={(v) => set({ theme: v })} labels={{ system: t('System'), dark: t('Night'), light: t('Day') }} />
      <Text color="textSecondary">{t('Night is my favourite: everything glows. System follows your phone.')}</Text>
    </Screen>
  );
}
