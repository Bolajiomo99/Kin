import { View } from 'react-native';
import { router } from 'expo-router';
import { Pet } from './Pet';
import { useStage } from '@/state/pet';
import { Bubble, Button, Card, Pill } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

export function GameOver({ score, best, again, stars, newBest }: { score: string; best?: string; again: () => void; stars?: number; newBest?: boolean }) {
  const t = useT();
  const stage = useStage();
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingTop: 12 }}>
      <Bubble text={newBest ? t('A new best! You are amazing!') : t('That was fun! Again?')} />
      <Pet stage={stage} size={170} mood={newBest ? 'flying' : 'happy'} />
      <Card style={{ alignSelf: 'stretch', alignItems: 'center', gap: 6 }}>
        <Text v="display">{score}</Text>
        {best ? (
          <Text v="bodyS" color="soft">
            {t('Best: {best}', { best })}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {stars ? <Pill icon="star" label={t('+{n} moon stars', { n: stars })} /> : null}
          {newBest ? <Pill icon="trophy" label={t('New best!')} color="mint" /> : null}
        </View>
      </Card>
      <View style={{ alignSelf: 'stretch', gap: 10 }}>
        <Button label={t('Play again')} onPress={again} />
        <Button v="ghost" label={t('Done')} onPress={() => router.back()} />
      </View>
    </View>
  );
}
