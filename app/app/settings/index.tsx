import { router, type Href } from 'expo-router';
import { languageNames } from '@/i18n';
import { useSettings } from '@/state/settings';
import { useUsage } from '@/brain/usage';
import { useGoogle } from '@/services/google';
import { useCredits } from '@/state/credits';
import { Card, Header, Label, Row, RowValue, Screen } from '@/ui/kit';
import type { IconName } from '@/ui/Icon';
import type { ColorName } from '@/theme/tokens';

type Item = { icon: IconName; color?: ColorName; title: string; sub?: string; value?: string; to: Href };

export default function Settings() {
  const s = useSettings();
  const spent = useUsage((u) => u.spent);
  const google = useGoogle((g) => g.linked);
  const credits = useCredits((c) => c.balance);
  const groups: { label: string; items: Item[] }[] = [
    {
      label: 'KIN',
      items: [
        { icon: 'volume', title: 'Name, voice and language', value: `${s.kinName} · ${languageNames[s.language]}`, to: '/settings/voice' },
        { icon: 'sun', title: 'Appearance', value: s.theme === 'system' ? 'System' : s.theme === 'dark' ? 'Dark' : 'Light', to: '/settings/appearance' },
      ],
    },
    {
      label: 'BRAIN',
      items: [
        { icon: 'sparkles', color: 'moon', title: 'Kin credits', sub: 'Smart answers without your own key', value: `${credits}`, to: '/settings/credits' },
        { icon: 'key', title: 'Claude key', sub: 'Stored only on this phone', to: '/settings/key' },
        { icon: 'zap', color: 'moon', title: 'Spending', value: `$${spent.toFixed(2)} of $${s.monthlyLimitUsd}`, to: '/settings/usage' },
        { icon: 'shield', color: 'success', title: 'What Kin can do alone', sub: 'Money and passwords always ask', to: '/settings/autonomy' },
        { icon: 'bulb', title: 'Memories', sub: 'See and delete what Kin knows', to: '/settings/memories' },
      ],
    },
    {
      label: 'ON YOUR PHONE',
      items: [
        { icon: 'message', title: 'WhatsApp and socials', sub: 'Chats, posts and replies', to: '/assistant/social' },
        { icon: 'apps', title: 'Floating Kin and "Hey Kin"', value: s.wake.enabled ? 'Listening' : s.overlay.enabled ? 'On' : 'Off', to: '/settings/overlay' },
        { icon: 'moon', color: 'moon', title: 'Quiet hours', value: s.quiet.enabled ? `${s.quiet.from}–${s.quiet.to}` : 'Off', to: '/settings/quiet' },
        { icon: 'bell', title: 'Notifications', to: '/settings/notifications' },
      ],
    },
    {
      label: 'ACCOUNT AND PRIVACY',
      items: [
        { icon: 'user', title: 'Account', sub: google ? 'Google connected' : undefined, to: '/settings/account' },
        { icon: 'lock', title: 'Privacy and data', to: '/settings/privacy' },
        { icon: 'star', title: 'About Kin', to: '/settings/about' },
      ],
    },
  ];
  return (
    <Screen>
      <Header title="Settings" />
      {groups.map((g) => (
        <Card key={g.label} style={{ gap: 4 }}>
          <Label>{g.label}</Label>
          {g.items.map((i) => (
            <Row key={i.title} icon={i.icon} iconColor={i.color} title={i.title} sub={i.sub} right={i.value ? <RowValue text={i.value} /> : 'chev'} onPress={() => router.push(i.to)} />
          ))}
        </Card>
      ))}
    </Screen>
  );
}
