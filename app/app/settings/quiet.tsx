import { Pressable, View } from 'react-native';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, Header, Label, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { formatLocale, useT } from '@/i18n';

const hours = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
// One letter (or character) per weekday, Sunday first, in the app's language.
const dayLetters = (loc: string) => Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(loc, { weekday: 'narrow' }));
const dayName = (loc: string, i: number) => new Date(2023, 0, 1 + i).toLocaleDateString(loc, { weekday: 'long' });

function Hours({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {hours.map((h) => (
        <Pressable key={h} accessibilityRole="button" accessibilityState={{ selected: value === h }} onPress={() => onChange(h)} style={{ paddingHorizontal: 8, paddingVertical: 6, borderRadius: 10, backgroundColor: value === h ? c.gold : c.bgRaised }}>
          <Text v="bodyS" color={value === h ? 'textOnAccent' : 'textPrimary'}>
            {h}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function Quiet() {
  const t = useT();
  const { c } = useTheme();
  const { quiet, set, language } = useSettings();
  const loc = formatLocale[language];
  const q = (p: Partial<typeof quiet>) => set({ quiet: { ...quiet, ...p } });
  return (
    <Screen>
      <Header title={t('Quiet hours')} />
      <Text color="textSecondary">{t("During quiet hours I don't talk out loud or nudge you, and I ask before doing anything for you.")}</Text>
      <Card>
        <Row title={t('Quiet hours')} value={quiet.enabled} onToggle={(v) => q({ enabled: v })} />
      </Card>
      {quiet.enabled ? (
        <>
          <Label>{t('FROM {time}', { time: quiet.from })}</Label>
          <Hours value={quiet.from} onChange={(v) => q({ from: v })} />
          <Label>{t('UNTIL {time}', { time: quiet.to })}</Label>
          <Hours value={quiet.to} onChange={(v) => q({ to: v })} />
          <Label>{t('DAYS')}</Label>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {dayLetters(loc).map((d, i) => (
              <Pressable key={i} accessibilityRole="checkbox" accessibilityLabel={dayName(loc, i)} accessibilityState={{ checked: quiet.days[i] }} onPress={() => q({ days: quiet.days.map((x, j) => (j === i ? !x : x)) })} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: quiet.days[i] ? c.gold : c.bgRaised }}>
                <Text v="button" color={quiet.days[i] ? 'textOnAccent' : 'textSecondary'}>
                  {d}
                </Text>
              </Pressable>
            ))}
          </View>
          <Card style={{ gap: 4 }}>
            <Row title={t('Let urgent things through')} sub={t('Reminders you set and calls from favourites')} value={quiet.urgent} onToggle={(v) => q({ urgent: v })} />
            <Row title={t('Quiet in meetings')} sub={t("When your calendar says you're busy")} value={quiet.meetings} onToggle={(v) => q({ meetings: v })} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
