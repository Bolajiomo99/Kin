import { useMemo } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ALL_QUESTS_BONUS, dayKey, questsFor } from '@/pet/garden';
import { useGarden } from '@/state/garden';
import { useTheme } from '@/theme/ThemeProvider';
import { tint } from '@/theme/tokens';
import { Bubble, Button, Card, Header, Note, Pill, ProgressBar, Screen, StarCount } from '@/ui/kit';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const ICON: Record<string, IconName> = { feed: 'bowl', pat: 'heart', flight: 'moon', catch: 'moon', match: 'star', talk: 'chat', task: 'tasks', nap: 'moon', decorate: 'palette', photo: 'camera' };

export default function Quests() {
  const t = useT();
  const { c } = useTheme();
  const g = useGarden();
  const today = dayKey(Date.now());
  const list = useMemo(() => questsFor(today), [today]);
  const q = g.quests.day === today ? g.quests : { progress: {} as Record<string, number>, claimed: [] as string[] };
  const done = list.filter((d) => (q.progress[d.id] ?? 0) >= d.target).length;
  const hours = 24 - new Date().getHours();

  return (
    <Screen>
      <Header title={t("Today's quests")} right={<StarCount n={g.stars} />} />
      <Bubble text={done === 3 ? t('You did them all! Best day ever.') : t('Three little things for today. No rush, and nothing is lost if we skip one.')} />
      {list.map((d) => {
        const n = q.progress[d.id] ?? 0;
        const ready = n >= d.target;
        const claimed = q.claimed.includes(d.id);
        return (
          <Card key={d.id} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: tint(ready ? c.mint : c.gold), alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={claimed ? 'check' : ICON[d.event] ?? 'star'} size={22} color={ready ? 'mint' : 'gold'} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text v="bodyBold">{t(d.title)}</Text>
                <Text v="bodyS" color="soft">
                  {n}/{d.target}
                </Text>
              </View>
              {claimed ? (
                <Pill icon="check" label={t('Got it')} color="mint" />
              ) : ready ? (
                <Button
                  small
                  label={`+${d.stars}`}
                  icon="star"
                  onPress={() => {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                    g.claimQuest(d.id);
                  }}
                />
              ) : (
                <Pill icon="star" label={`+${d.stars}`} />
              )}
            </View>
            {!claimed ? <ProgressBar value={n / d.target} color={ready ? 'mint' : 'gold'} /> : null}
          </Card>
        );
      })}
      <Note icon="gift" color="lav" text={t('Finish all three for a bonus of {n} stars. New quests in {h} hours.', { n: ALL_QUESTS_BONUS, h: hours })} />
    </Screen>
  );
}
