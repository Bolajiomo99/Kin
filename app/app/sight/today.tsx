import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { speak, quiet } from '@/lib/sight';
import { anotherStory, giftOfDay, type Gift } from '@/lib/surprisesPure';
import { dayKey, hello } from '@/lib/everydayPure';
import { useStars } from '@/lib/sightStars';
import { playRain } from '@/lib/tones';
import { useEveryday } from '@/state/everyday';
import { useSettings } from '@/state/settings';
import { Button, Card, Header, KinBig, KinSays, Pill, Row, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Today with Kin (design E1/E2): one small gift a day. Opening it gives a moon star the first time.
// Morning and good-night check-ins live here too.

export default function Today() {
  const t = useT();
  const { owned, stars } = useStars();
  const name = useSettings((s) => s.userName);
  const days = useEveryday((s) => s.days.length);
  const day = dayKey();
  const [gift, setGift] = useState<Gift>(giftOfDay(day, owned));
  const [more, setMore] = useState(0);
  const [rain, setRain] = useState(false);

  useEffect(() => {
    const first = useEveryday.getState().openedSurprise();
    const g = giftOfDay(day, owned);
    setGift(g);
    speak(`${hello(name)} ${first ? t('Here is today’s gift, and a moon star for opening it.') : t('Here is today’s gift again.')} ${g.title}. ${g.text}`);
    return () => {
      quiet();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hour = new Date().getHours();
  const night = hour >= 20 || hour < 5;

  return (
    <Screen>
      <Header eyebrow={`${t('Day')} ${days} ${t('together')}`} title={t('Today with Kin')} right={<Pill label={`⭐ ${stars}`} color="gold" />} />
      <KinBig mood={night ? 'sleepy' : 'happy'} size={130} />
      <Card tint={gift.kind === 'story' ? 'lav' : gift.kind === 'joke' ? 'peach' : gift.kind === 'fact' ? 'sky' : 'mint'}>
        <Text v="titleS">{gift.title}</Text>
        <Text v="body">{gift.text}</Text>
      </Card>
      <Button icon="volume" label={t('Read it again')} onPress={() => speak(gift.text)} />
      <Button
        v="secondary"
        icon="book"
        label={t('Another story')}
        onPress={() => {
          const g = anotherStory(day, owned, more);
          setMore(more + 1);
          setGift(g);
          speak(`${g.title}. ${g.text}`);
        }}
      />
      {night ? (
        <KinSays text={t('Good night. Tell me one good thing about today, and I will keep it in our diary.')} mood="sleepy" />
      ) : hour < 11 ? (
        <KinSays text={t('Good morning! Ask me about the weather before you go out.')} />
      ) : null}
      {owned.includes('rain') ? (
        <Row
          icon="cloud"
          iconColor="sky"
          title={rain ? t('Stop the rain') : t('Rain sounds for sleep')}
          onPress={() => {
            playRain(!rain).catch(() => {});
            setRain(!rain);
          }}
        />
      ) : null}
      <Row icon="book" iconColor="gold" title={t('Kin’s diary')} sub={t('What we did together')} onPress={() => router.push('/sight/diary')} />
      <Row icon="shop" iconColor="pink" title={t('Star shop')} sub={t('Spend moon stars on treats')} onPress={() => router.push('/sight/shop')} />
    </Screen>
  );
}
