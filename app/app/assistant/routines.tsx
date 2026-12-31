import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { routineInfo, useRoutines, type RoutineId } from '@/state/routines';
import { Card, Header, Label, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';
import { useT } from '@/i18n';

const times = ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00', '12:00', '18:00', '19:00', '20:00', '20:30', '21:00', '22:00'];

export default function Routines() {
  const t = useT();
  const { c } = useTheme();
  const { routines, set } = useRoutines();
  const [open, setOpen] = useState<RoutineId | null>(null);
  return (
    <Screen>
      <Header title={t('Routines')} />
      <Text color="textSecondary">{t("Little things I do every day without you asking. I'll send a gentle notification; tap it and I get to work.")}</Text>
      <Label>{t('DAILY')}</Label>
      <Card style={{ gap: 6 }}>
        {(Object.keys(routineInfo) as RoutineId[]).map((id) => {
          const info = routineInfo[id];
          const r = routines[id];
          return (
            <View key={id} style={{ gap: 6 }}>
              <Row title={t(info.title)} sub={info.times ? t(info.sub) : `${t(info.sub)} · ${r.time}`} value={r.on} onToggle={(on) => set(id, { on })} onPress={info.times ? undefined : () => setOpen(open === id ? null : id)} />
              {open === id ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 6 }}>
                  {times.map((t) => (
                    <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: r.time === t }} onPress={() => set(id, { time: t, on: true })} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: r.time === t ? c.gold : c.bgRaised }}>
                      <Text v="bodyS" color={r.time === t ? 'textOnAccent' : 'textPrimary'}>
                        {t}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}
