import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import { languageNames } from '@/i18n';
import { useSettings } from '@/state/settings';
import { useUsage } from '@/brain/usage';
import { useGoogle } from '@/services/google';
import { useCredits } from '@/state/credits';
import { Bubble, Card, Header, Label, Row, RowValue, Screen } from '@/ui/kit';
import type { IconName } from '@/ui/Icon';
import type { ColorName } from '@/theme/tokens';
import { useT } from '@/i18n';

type Item = { icon: IconName; color?: ColorName; title: string; sub?: string; value?: string; to: Href };

export default function Settings() {
  const t = useT();
  const s = useSettings();
  const spent = useUsage((u) => u.spent);
  const google = useGoogle((g) => g.linked);
  const credits = useCredits((c) => c.balance);
  const groups: { label: string; items: Item[] }[] = [
    {
      label: 'KIN',
      items: [
        { icon: 'volume', color: 'peach', title: 'Name, voice and language', value: `${s.kinName} · ${languageNames[s.language]}`, to: '/settings/voice' },
        { icon: 'sun', color: 'gold', title: t('Appearance'), value: s.theme === 'system' ? t('System') : s.theme === 'dark' ? t('Dark') : t('Light'), to: '/settings/appearance' },
      ],
    },
    {
      label: 'BRAIN',
      items: [
        { icon: 'sparkles', color: 'lav', title: 'Kin credits', sub: 'Smart answers without your own key', value: `${credits}`, to: '/settings/credits' },
        { icon: 'key', color: 'gold', title: 'Claude key', sub: 'Stored only on this phone', to: '/settings/key' },
        { icon: 'zap', color: 'sky', title: 'Spending', value: t('${spent} of ${limit}', { spent: spent.toFixed(2), limit: s.monthlyLimitUsd }), to: '/settings/usage' },
        { icon: 'shield', color: 'mint', title: 'What Kin can do alone', sub: 'Money and passwords always ask', to: '/settings/autonomy' },
        { icon: 'bulb', color: 'lav', title: 'Memories', sub: 'See and delete what Kin knows', to: '/settings/memories' },
      ],
    },
    {
      label: 'ON YOUR PHONE',
      items: [
        { icon: 'message', color: 'mint', title: 'WhatsApp and socials', sub: 'Chats, posts and replies', to: '/assistant/social' },
        { icon: 'eye', color: 'sky', title: s.mode === 'sight' ? 'Kin Sight settings' : 'Switch to Kin Sight', sub: 'For people who are blind or cannot see well', to: '/sight/settings' },
        { icon: 'laptop', color: 'lav', title: 'Your laptop', sub: 'Do things on it, clipboard and files', to: '/laptop' },
        Platform.OS === 'ios'
          ? { icon: 'apps', color: 'gold', title: t('Kin outside the app'), sub: t('Siri, widget and Dynamic Island'), to: '/settings/overlay' }
          : { icon: 'apps', color: 'gold', title: t('Floating Kin and "Hey Kin"'), value: s.wake.enabled ? t('Listening') : s.overlay.enabled ? t('On') : t('Off'), to: '/settings/overlay' },
        { icon: 'moon', color: 'lav', title: 'Quiet hours', value: s.quiet.enabled ? `${s.quiet.from}–${s.quiet.to}` : t('Off'), to: '/settings/quiet' },
        { icon: 'bell', color: 'peach', title: 'Notifications', to: '/settings/notifications' },
      ],
    },
    {
      label: 'ACCOUNT AND PRIVACY',
      items: [
        { icon: 'user', color: 'sky', title: t('Account'), sub: google ? t('Google connected') : undefined, to: '/settings/account' },
        { icon: 'lock', color: 'mint', title: 'Privacy and data', to: '/settings/privacy' },
        { icon: 'star', color: 'gold', title: 'About Kin', to: '/settings/about' },
      ],
    },
  ];
  return (
    <Screen>
      <Header title={t('Settings')} />
      <Bubble text={t('Make me just right for you. Everything here can be changed later.')} />
      {groups.map((g) => (
        <Card key={g.label} style={{ gap: 2 }}>
          <Label>{t(g.label)}</Label>
          {g.items.map((i) => (
            <Row key={i.title} icon={i.icon} iconColor={i.color} title={t(i.title)} sub={i.sub ? t(i.sub) : undefined} right={i.value ? <RowValue text={i.value} /> : 'chev'} onPress={() => router.push(i.to)} />
          ))}
        </Card>
      ))}
    </Screen>
  );
}
