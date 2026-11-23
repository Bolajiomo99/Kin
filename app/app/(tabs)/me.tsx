import { router } from 'expo-router';
import { View } from 'react-native';
import { Pet } from '@/pet/Pet';
import { LevelBar } from '@/pet/Stats';
import { usePet, useStage, useLevel } from '@/state/pet';
import { useSettings } from '@/state/settings';
import { useTasks } from '@/state/tasks';
import { Card, Header, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const stageNames = { egg: 'Egg', hatchling: 'Hatchling', young: 'Young fox', grown: 'Grown fox' };

export default function MeTab() {
  const t = useT();
  const { userName, kinName } = useSettings();
  const bornAt = usePet((s) => s.bornAt);
  const stage = useStage();
  const level = useLevel();
  const done = useTasks((s) => s.tasks.filter((t) => t.done).length);
  const days = Math.max(1, Math.ceil((Date.now() - bornAt) / 86_400_000));
  return (
    <Screen>
      <Header title={t('Me')} back={false} />
      <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 20 }}>
        <Pet stage={stage} size={140} still />
        <Text v="titleL">
          {userName || t('You')} & {kinName}
        </Text>
        <Text color="textSecondary">
          {t('Days together: {days}', { days })} · {t(stageNames[stage])} · {t('Level {n}', { n: level })}
        </Text>
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card style={{ flex: 1, alignItems: 'center' }}>
          <Text v="titleL">{done}</Text>
          <Text v="label" color="textSecondary">
            {t('TASKS DONE')}
          </Text>
        </Card>
        <Card style={{ flex: 1, alignItems: 'center' }}>
          <Text v="titleL">{days}</Text>
          <Text v="label" color="textSecondary">
            {t('DAYS')}
          </Text>
        </Card>
      </View>
      <Card>
        <LevelBar />
      </Card>
      <Card style={{ gap: 4 }}>
        <Row icon="bulb" title={t('What Kin remembers')} right="chev" onPress={() => router.push('/settings/memories')} />
        <Row icon="shield" iconColor="success" title={t('What Kin can do alone')} right="chev" onPress={() => router.push('/settings/autonomy')} />
        <Row icon="user" title={t('Account')} right="chev" onPress={() => router.push('/settings/account')} />
        <Row icon="sliders" title={t('All settings')} right="chev" onPress={() => router.push('/settings')} />
      </Card>
    </Screen>
  );
}
