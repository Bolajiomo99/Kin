import { useState } from 'react';
import { buzz, speak } from '@/lib/sight';
import { SHOP } from '@/lib/everydayPure';
import { buyTreat, useStars } from '@/lib/sightStars';
import { Header, Hero, KinSays, Option, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Star shop (design E4): moon stars from games and little wins buy treats. Stars are shared with
// Kin's Moon Garden, so you can spend them in either place.

const ICON = { stories: 'book', jokes: 'gift', sounds: 'cloud', riddles: 'ask' } as const;
const TINT = { stories: 'lav', jokes: 'peach', sounds: 'sky', riddles: 'gold' } as const;

export default function Shop() {
  const t = useT();
  const { stars, owned } = useStars();
  const [note, setNote] = useState('');
  const tell = (x: string) => {
    setNote(x);
    speak(x);
  };
  return (
    <Screen>
      <Header eyebrow={t('Treats')} title={t('Star shop')} />
      <Hero big={`⭐ ${stars}`} small={t('moon stars')} tint="gold" />
      {note ? <KinSays text={note} /> : null}
      {SHOP.map((item) => {
        const have = owned.includes(item.id);
        return (
          <Option
            key={item.id}
            title={`${t(item.title)} · ${have ? t('Yours') : `⭐ ${item.price}`}`}
            sub={t(item.sub)}
            icon={ICON[item.kind]}
            tint={TINT[item.kind]}
            selected={have}
            onPress={() => {
              if (have) return tell(`${t(item.title)} ${t('is already yours.')}`);
              const r = buyTreat(item);
              if (r.ok) {
                buzz('ok');
                tell(`${t('Yay! You got')} ${t(item.title)}. ${t('You have')} ${r.stars} ${t('stars left.')}`);
              } else tell(`${t('You need')} ${r.need} ${t('more stars. Play a game to win some!')}`);
            }}
          />
        );
      })}
    </Screen>
  );
}
