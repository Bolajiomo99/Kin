import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { DecorArt } from '@/pet/art';
import { DECOR, type DecorDef } from '@/pet/garden';
import { useGarden } from '@/state/garden';
import { useLevel } from '@/state/pet';
import { useTheme } from '@/theme/ThemeProvider';
import { tint } from '@/theme/tokens';
import { Bubble, Button, Card, Header, Note, Pill, Screen, Sheet, StarCount } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

export default function Shop() {
  const t = useT();
  const { c } = useTheme();
  const g = useGarden();
  const level = useLevel();
  const [pick, setPick] = useState<DecorDef | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const buy = (d: DecorDef) => {
    const r = g.buy(d.id, level);
    if (r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSaid(d.wear ? t('I love my new {name}! Do I look cosy?', { name: t(d.name) }) : t('I put the {name} in the Den. Come and see!', { name: t(d.name) }));
    } else setSaid(r.reason === 'stars' ? t('We need a few more moon stars. Shall we play a game?') : r.reason === 'level' ? t('I need to grow a little more first.') : t('We already have that one.'));
    setPick(null);
  };

  return (
    <Screen>
      <Header title={t('Den shop')} right={<StarCount n={g.stars} />} />
      <Bubble text={said ?? t('Spend moon stars on cosy things for our Den. Everything stays ours forever.')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {DECOR.map((d) => {
          const owned = g.owned.includes(d.id);
          const locked = level < d.level;
          return (
            <Card key={d.id} onPress={() => setPick(d)} style={{ width: '47%', flexGrow: 1, alignItems: 'center', gap: 6, opacity: locked ? 0.6 : 1 }}>
              <View style={{ width: 92, height: 92, borderRadius: 26, backgroundColor: tint(c.gold), alignItems: 'center', justifyContent: 'center' }}>
                <DecorArt id={d.id} size={72} />
              </View>
              <Text v="titleS" center>
                {t(d.name)}
              </Text>
              {owned ? <Pill icon="check" label={t('In the Den')} color="mint" /> : locked ? <Pill icon="lock" label={t('Level {n}', { n: d.level })} color="lav" /> : <Pill icon="star" label={String(d.price)} />}
            </Card>
          );
        })}
      </View>
      <Note icon="gamepad" color="sky" text={t('Earn moon stars from games, quests, the daily gift and when Kin grows.')} />
      <Sheet visible={!!pick} onClose={() => setPick(null)} title={pick ? t(pick.name) : ''}>
        {pick ? (
          <>
            <View style={{ alignItems: 'center' }}>
              <DecorArt id={pick.id} size={120} />
            </View>
            <Text v="body" color="soft" center>
              {t(pick.note)}
            </Text>
            {g.owned.includes(pick.id) ? (
              <Button v="soft" label={t('Move it in the Den')} icon="palette" onPress={() => { setPick(null); router.push('/garden/decorate'); }} />
            ) : level < pick.level ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                <Icon name="lock" size={16} color="soft" />
                <Text v="bodyS" color="soft">
                  {t('Opens when Kin reaches level {n}', { n: pick.level })}
                </Text>
              </View>
            ) : (
              <Button label={t('Buy for {n} stars', { n: pick.price })} icon="star" disabled={g.stars < pick.price} onPress={() => buy(pick)} />
            )}
            {g.stars < pick.price && !g.owned.includes(pick.id) && level >= pick.level ? (
              <Text v="tiny" color="soft" center>
                {t('{n} more stars to go', { n: pick.price - g.stars })}
              </Text>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
