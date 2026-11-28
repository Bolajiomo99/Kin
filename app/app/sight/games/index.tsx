import { useEffect } from 'react';
import { router } from 'expo-router';
import { speak } from '@/lib/sight';
import { useStars } from '@/lib/sightStars';
import { Header, KinSays, Option, Pill, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Games (design G1): made for ears. Kin explains each one and plays along.

export default function Games() {
  const t = useT();
  const { stars } = useStars();
  useEffect(() => {
    speak(t('Two games. Echo Trail: follow my sound left, right or ahead. Kin Asks: riddles, a Nigeria quiz and proverbs. Which one?'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Screen>
      <Header eyebrow={t('Games')} title={t('Let’s play!')} right={<Pill label={`⭐ ${stars}`} color="gold" />} />
      <KinSays text={t('Pick a game. You win moon stars for your garden.')} />
      <Option title={t('Echo Trail')} sub={t('Swipe toward my sound. Headphones help!')} tint="sky" icon="volume" onPress={() => router.push('/sight/games/echo')} />
      <Option title={t('Kin Asks: riddles')} sub={t('I ask, you answer out loud')} tint="lav" icon="ask" onPress={() => router.push({ pathname: '/sight/games/asks', params: { kind: 'riddle' } })} />
      <Option title={t('Kin Asks: Nigeria quiz')} sub={t('How well do you know Naija?')} tint="mint" icon="star" onPress={() => router.push({ pathname: '/sight/games/asks', params: { kind: 'quiz' } })} />
      <Option title={t('Kin Asks: proverbs')} sub={t('I start, you finish. English and Yorùbá')} tint="gold" icon="book" onPress={() => router.push({ pathname: '/sight/games/asks', params: { kind: 'proverb' } })} />
    </Screen>
  );
}
