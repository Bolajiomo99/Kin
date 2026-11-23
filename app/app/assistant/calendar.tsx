import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useGoogle } from '@/services/google';
import { listEvents, type CalEvent } from '@/services/calendar';
import { useChat } from '@/state/chat';
import { ConnectGoogle } from '@/ui/ConnectGoogle';
import { Card, Chip, Header, Label, Pill, Screen, Seg } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { formatLocale, useT } from '@/i18n';
import { useSettings } from '@/state/settings';

const range = (days: number) => {
  const a = new Date();
  a.setHours(0, 0, 0, 0);
  const b = new Date(a.getTime() + days * 86_400_000);
  return [a.toISOString(), b.toISOString()] as const;
};

const fmtTime = (e: CalEvent, allDay: string, loc: string) =>
  e.allDay ? allDay : `${new Date(e.start).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })} – ${new Date(e.end).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })}`;
const dayOf = (e: CalEvent, loc: string) => new Date(e.allDay ? `${e.start}T00:00` : e.start).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'short' });

export default function Calendar() {
  const t = useT();
  const loc = formatLocale[useSettings((s) => s.language)];
  const linked = useGoogle((s) => s.linked);
  const send = useChat((s) => s.send);
  const [view, setView] = useState<'today' | 'week'>('today');
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!linked) return;
    setErr(null);
    try {
      const [a, b] = range(view === 'today' ? 1 : 7);
      setEvents(await listEvents(a, b, 50));
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('Could not load calendar'));
    }
  }, [linked, view, t]);

  useEffect(() => {
    load();
  }, [load]);

  const ask = (q: string) => {
    router.push('/(tabs)/chat');
    send(q);
  };
  const groups = events.reduce<Record<string, CalEvent[]>>((g, e) => ((g[dayOf(e, loc)] ??= []).push(e), g), {});

  return (
    <Screen>
      <Header title={t('Calendar')} />
      {!linked ? (
        <ConnectGoogle what={t('your calendar')} />
      ) : (
        <>
          <Seg options={['today', 'week'] as const} value={view} onChange={setView} labels={{ today: t('Today'), week: t('This week') }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip icon="plus" label={t('Add an event')} onPress={() => ask(t('Help me add something to my calendar.'))} />
            <Chip icon="clock" label={t('When am I free?')} onPress={() => ask(t('When am I free this week?'))} />
          </View>
          {err ? <Pill label={err} color="danger" /> : null}
          {events.length === 0 ? (
            <Card>
              <Text color="textSecondary">{view === 'today' ? t('Nothing today. Free as a fox!') : t('An empty week. Plenty of time to play.')}</Text>
            </Card>
          ) : (
            Object.entries(groups).map(([day, evs]) => (
              <View key={day} style={{ gap: 8 }}>
                <Label>{day.toLocaleUpperCase(loc)}</Label>
                <Card style={{ gap: 10 }}>
                  {evs.map((e) => (
                    <View key={e.id} style={{ gap: 2 }}>
                      <Text v="titleS">{e.title}</Text>
                      <Text v="bodyS" color="textSecondary">
                        {fmtTime(e, t('All day'), loc)}
                        {e.location ? ` · ${e.location}` : ''}
                      </Text>
                    </View>
                  ))}
                </Card>
              </View>
            ))
          )}
        </>
      )}
    </Screen>
  );
}
