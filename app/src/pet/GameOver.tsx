import { View } from 'react-native';
import { router } from 'expo-router';
import { Pet } from './Pet';
import { useStage } from '@/state/pet';
import { Bubble, Button } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

export function GameOver({ score, best, again }: { score: string; best?: string; again: () => void }) {
  const t = useT();
  const stage = useStage();
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingTop: 24 }}>
      <Bubble text={t('That was fun! Again?')} />
      <Pet stage={stage} size={180} />
      <Text v="display">{score}</Text>
      {best ? <Text color="textSecondary">{t('Best: {best}', { best })}</Text> : null}
      <View style={{ alignSelf: 'stretch', gap: 10 }}>
        <Button label={t('Play again')} onPress={again} />
        <Button v="ghost" label={t('Done')} onPress={() => router.back()} />
      </View>
    </View>
  );
}
