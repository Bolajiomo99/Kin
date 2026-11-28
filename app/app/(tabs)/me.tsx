import { router } from 'expo-router';
import { View } from 'react-native';
import { Pet } from '@/pet/Pet';
import { LevelBar } from '@/pet/Stats';
import { daysTogether, STICKERS } from '@/pet/garden';
import { useGarden } from '@/state/garden';
import { usePet, useStage, useLevel } from '@/state/pet';
import { useSettings } from '@/state/settings';
import { useTasks } from '@/state/tasks';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, Header, Pill, Row, Screen, StarCount } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const stageNames = { egg: 'Egg', hatchling: 'Hatchling', young: 'Young fox', grown: 'Grown fox' };

function Stat({ n, label }: { n: number | string; label: string }) {
  return (
    <Card style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 14 }}>
      <Text v="titleL">{n}</Text>
      <Text v="tiny" color="soft" center>
        {label}
      </Text>
    </Card>
  );
}

export default function MeTab() {
  const t = useT();
  const { c } = useTheme();
  const { userName, kinName } = useSettings();
  const bornAt = usePet((s) => s.bornAt);
  const stage = useStage();
  const level = useLevel();
  const done = useTasks((s) => s.tasks.filter((t) => t.done).length);
  const stars = useGarden((s) => s.stars);
  const stickers = useGarden((s) => s.stickers.length);
  const days = daysTogether(bornAt, Date.now());
  return (
    <Screen tabs>
      <Header title={t('Me')} back={false} />
      <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 22, backgroundColor: c.raised }}>
        <Pet stage={stage} size={150} still />
        <Text v="titleL" center>
          {userName || t('You')} & {kinName}
        </Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Pill icon="heart" color="peach" label={t('Day {n} together', { n: days })} />
          <Pill icon="leaf" color="mint" label={t(stageNames[stage])} />
          <Pill icon="star" label={t('Level {n}', { n: level })} />
        </View>
        <StarCount n={stars} onPress={() => router.push('/garden/shop')} />
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat n={done} label={t('Tasks done')} />
        <Stat n={days} label={t('Days')} />
        <Stat n={`${stickers}/${STICKERS.length}`} label={t('Stickers')} />
      </View>
      <Card>
        <LevelBar />
      </Card>
      <Card style={{ gap: 2 }}>
        <Row icon="trophy" iconColor="gold" title={t('Sticker book')} right="chev" onPress={() => router.push('/garden/stickers')} />
        <Row icon="book" iconColor="peach" title={t("Kin's diary")} right="chev" onPress={() => router.push('/garden/diary')} />
        <Row icon="photo" iconColor="sky" title={t('Photo album')} right="chev" onPress={() => router.push('/garden/photo')} />
      </Card>
      <Card style={{ gap: 2 }}>
        <Row icon="bulb" iconColor="lav" title={t('What Kin remembers')} right="chev" onPress={() => router.push('/settings/memories')} />
        <Row icon="shield" iconColor="mint" title={t('What Kin can do alone')} right="chev" onPress={() => router.push('/settings/autonomy')} />
        <Row icon="user" iconColor="sky" title={t('Account')} right="chev" onPress={() => router.push('/settings/account')} />
        <Row icon="sliders" iconColor="soft" title={t('All settings')} right="chev" onPress={() => router.push('/settings')} />
      </Card>
    </Screen>
  );
}
