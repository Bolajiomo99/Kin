import { router } from 'expo-router';
import { Card, Header, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

export default function Games() {
  const t = useT();
  return (
    <Screen>
      <Header title={t('Play')} />
      <Text color="textSecondary">{t('Playing makes me happy and helps me grow. A little tiring though!')}</Text>
      <Card style={{ gap: 4 }}>
        <Row icon="moon" iconColor="moon" title={t('Catch the moons')} sub={t('Tap the glowing moons before they fade')} right="chev" onPress={() => router.push('/games/catch')} />
        <Row icon="star" title={t('Star match')} sub={t('Find the matching pairs')} right="chev" onPress={() => router.push('/games/match')} />
      </Card>
    </Screen>
  );
}
