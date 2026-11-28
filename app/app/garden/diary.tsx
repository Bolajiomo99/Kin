import { View } from 'react-native';
import { dayKey, diaryLines } from '@/pet/garden';
import { useGarden } from '@/state/garden';
import { useSettings } from '@/state/settings';
import { Bubble, Card, Header, Pill, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { formatLocale, useT } from '@/i18n';

export default function Diary() {
  const t = useT();
  const diary = useGarden((s) => s.diary);
  const album = useGarden((s) => s.album);
  const { userName, kinName, language } = useSettings();
  const today = dayKey(Date.now());
  const days = Object.keys(diary).sort().reverse();
  if (!days.includes(today)) days.unshift(today);
  const fmt = (d: string) => {
    const [y, m, dd] = d.split('-').map(Number);
    return new Date(y, m - 1, dd).toLocaleDateString(formatLocale[language], { weekday: 'long', day: 'numeric', month: 'long' });
  };

  return (
    <Screen>
      <Header title={t("{kin}'s diary", { kin: kinName })} />
      <Bubble text={t('I write a little every day. These are my favourite memories with you.')} />
      {days.slice(0, 30).map((d) => {
        const photos = album.filter((p) => dayKey(p.at) === d).length;
        return (
          <Card key={d} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text v="titleS" style={{ flex: 1 }}>
                {d === today ? t('Today') : fmt(d)}
              </Text>
              {photos ? <Pill icon="camera" label={String(photos)} color="sky" /> : null}
            </View>
            {diaryLines(diary[d] ?? {}, userName || t('You')).map((l, i) => (
              <Text key={i} v="bubble" style={{ fontSize: 15 }}>
                {t(l)}
              </Text>
            ))}
          </Card>
        );
      })}
    </Screen>
  );
}
