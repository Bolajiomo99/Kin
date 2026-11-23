import { View } from 'react-native';
import { useSettings, type Autonomy, type Category } from '@/state/settings';
import { Card, Header, Seg, Screen } from '@/ui/kit';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const cats: { id: Category; title: string; icon: IconName; sub: string }[] = [
  { id: 'reminders', title: 'Reminders and tasks', icon: 'clock', sub: 'Adding and ticking off' },
  { id: 'calendar', title: 'Calendar', icon: 'calendar', sub: 'Adding and moving events' },
  { id: 'email', title: 'Email', icon: 'mail', sub: 'Sending, drafting, archiving' },
  { id: 'messages', title: 'Messages', icon: 'message', sub: 'WhatsApp, SMS and chats' },
  { id: 'social', title: 'Social posts', icon: 'share', sub: 'Posting and replying' },
  { id: 'calls', title: 'Calls', icon: 'phone', sub: 'Calling people' },
  { id: 'phone', title: 'Phone control', icon: 'apps', sub: 'Opening apps, tapping for you' },
];

export default function AutonomyScreen() {
  const t = useT();
  const { autonomy, setAutonomy } = useSettings();
  return (
    <Screen>
      <Header title={t('What Kin can do alone')} />
      <Card tint="warning" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Icon name="shield" color="warning" />
        <Text v="bodyS" style={{ flex: 1 }}>
          {t("Money, payments, passwords, codes and ID details always need your OK. That can't be switched off.")}
        </Text>
      </Card>
      {cats.map((c) => (
        <Card key={c.id} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Icon name={c.icon} size={20} color="gold" />
            <View style={{ flex: 1 }}>
              <Text v="titleS">{t(c.title)}</Text>
              <Text v="bodyS" color="textSecondary">
                {t(c.sub)}
              </Text>
            </View>
          </View>
          <Seg<Autonomy> options={['do', 'ask', 'never']} value={autonomy[c.id]} onChange={(v) => setAutonomy(c.id, v)} labels={{ do: t('Just do it'), ask: t('Ask me'), never: t('Never') }} />
        </Card>
      ))}
      <Text v="bodyS" color="textSecondary" center>
        {t('Reading (checking email, looking at your calendar) never needs asking. Acting for you does, unless you say "just do it".')}
      </Text>
    </Screen>
  );
}
