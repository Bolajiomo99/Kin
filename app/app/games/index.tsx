import { router } from 'expo-router';
import { Card, Header, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';

export default function Games() {
  return (
    <Screen>
      <Header title="Play" />
      <Text color="textSecondary">Playing makes me happy and helps me grow. A little tiring though!</Text>
      <Card style={{ gap: 4 }}>
        <Row icon="moon" iconColor="moon" title="Catch the moons" sub="Tap the glowing moons before they fade" right="chev" onPress={() => router.push('/games/catch')} />
        <Row icon="star" title="Star match" sub="Find the matching pairs" right="chev" onPress={() => router.push('/games/match')} />
      </Card>
    </Screen>
  );
}
