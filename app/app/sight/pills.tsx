import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useListen } from '@/lib/listen';
import { buzz, leaving, saysNo, saysYes, useTell } from '@/lib/sight';
import { doseToMark, dosesToday, pillSpeech, sayTime, spokenPill, spokenTimes } from '@/lib/sightDayPure';
import { dayKey } from '@/lib/everydayPure';
import { usePills } from '@/state/pills';
import { Button, Card, Header, KinSays, Label, Row, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Medicine: say the name and the times once, then ask "did I take it?" any time.
// Kin only says a dose was taken if you marked it. It never guesses.

const clock = (at: number) => new Date(at).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' });

export default function Pills() {
  const t = useT();
  const { said } = useLocalSearchParams<{ said?: string }>();
  const { pills, log, add, remove, take, untake } = usePills();
  const [note, tell] = useTell();
  /** Waiting for the times of a medicine just named, or for a yes to what Kin heard. */
  const [draft, setDraft] = useState<{ name: string; times: string[] } | null>(null);
  const [now, setNow] = useState(new Date());

  const list = () => {
    const d = new Date();
    return dosesToday(usePills.getState().pills, usePills.getState().log, dayKey(d), d.getHours() * 60 + d.getMinutes());
  };

  const save = async (name: string, times: string[]) => {
    setDraft(null);
    const r = await add(name, times);
    buzz('ok');
    tell(`${t('Saved.')} ${name}, ${times.map(sayTime).join(` ${t('and')} `)}. ${r.reminds ? t('I will remind you every day.') : t('But notifications are off, so I cannot remind you. Please allow notifications for Kin in your phone settings.')}`);
  };

  const took = (name = '') => {
    const d = new Date();
    const all = list();
    const dose = doseToMark(all, d.getHours() * 60 + d.getMinutes(), name);
    if (!dose) {
      const last = [...all].reverse().find((x) => x.taken);
      buzz('warn');
      return tell(last ? `${t('You already marked')} ${last.pill.name} ${t('at')} ${clock(last.taken!.at)}. ${t('Nothing else is due now.')}` : pillSpeech(all, clock));
    }
    take(dose.pill.id, dose.time);
    buzz('ok');
    tell(`${t('Good. I marked')} ${dose.pill.name} ${t('as taken at')} ${clock(Date.now())}.`);
  };

  const hear = (words: string) => {
    if (draft?.times.length) {
      if (saysYes(words)) return save(draft.name, draft.times);
      if (saysNo(words)) {
        setDraft(null);
        return tell(t('Okay. Say the medicine and the times again.'));
      }
    }
    if (draft && !draft.times.length) {
      const times = spokenTimes(words);
      if (!times.length) return tell(t('What times? Like: 8 in the morning and 8 at night.'));
      return check(draft.name, times);
    }
    if (/\bdid i\b|\bhave i\b|\bwhat.*(next|today)\b/i.test(words)) return tell(pillSpeech(list(), clock));
    if (/\b(i|i've|have) (just )?(took|taken|take|drank|used)\b(?!.*\bat\b.*\bevery)/i.test(words) && !/remind|every/i.test(words)) {
      const named = pills.find((p) => words.toLowerCase().includes(p.name.toLowerCase()));
      return took(named?.name);
    }
    const p = spokenPill(words);
    if (!p.name) return tell(pillSpeech(list(), clock));
    if (!p.times.length) {
      setDraft({ name: p.name, times: [] });
      return tell(`${p.name}. ${t('What times? Like: 8 in the morning and 8 at night.')}`);
    }
    check(p.name, p.times);
  };

  /** Medicine is too important for a misheard word, so Kin reads it back first. */
  const check = (name: string, times: string[]) => {
    setDraft({ name, times });
    tell(`${name}, ${t('every day at')} ${times.map(sayTime).join(` ${t('and')} `)}. ${t('Is that right? Say yes or no.')}`);
  };

  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (said && !/^my (medicines?|drugs|pills|tablets)$/i.test(said)) hear(said);
    else tell(pillSpeech(list(), clock));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => {
      clearInterval(id);
      leaving();
    };
  }, []);

  const listen = useListen(hear);
  const today = dosesToday(pills, log, dayKey(now), now.getHours() * 60 + now.getMinutes());

  return (
    <Screen footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Tap and talk')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header eyebrow={t('Medicine')} title={t('My medicine')} />
      {note ? <KinSays text={note} mood={listen.listening ? 'listening' : 'happy'} /> : null}
      {draft?.times.length ? <Button icon="check" label={t('Yes, save it')} onPress={() => save(draft.name, draft.times)} /> : null}
      {pills.length ? <Button icon="check" v={draft ? 'secondary' : 'primary'} label={t('I took it')} hint={t('Marks the dose that is due now')} onPress={() => took()} /> : null}
      {pills.length ? <Button v="secondary" icon="ask" label={t('Did I take it?')} direct onPress={() => tell(pillSpeech(list(), clock))} /> : null}
      {today.length ? <Label>{t('Today')}</Label> : null}
      {today.map((d) => (
        <Row
          key={d.pill.id + d.time}
          icon={d.taken ? 'check' : 'pill'}
          iconColor={d.taken ? 'mint' : d.state === 'missed' ? 'coral' : d.state === 'due' ? 'gold' : 'lav'}
          title={`${d.pill.name}, ${sayTime(d.time)}`}
          sub={d.taken ? `${t('Taken at')} ${clock(d.taken.at)}` : d.state === 'missed' ? t('Not marked') : d.state === 'due' ? t('Due now') : t('Later')}
          onPress={() => {
            if (d.taken) {
              untake(d.pill.id, d.time);
              tell(`${t('Okay, not taken:')} ${d.pill.name}, ${sayTime(d.time)}.`);
            } else {
              take(d.pill.id, d.time);
              buzz('ok');
              tell(`${t('Marked as taken:')} ${d.pill.name}, ${sayTime(d.time)}.`);
            }
          }}
        />
      ))}
      {pills.length ? <Label>{t('My medicines')}</Label> : null}
      {pills.map((p) => (
        <Card key={p.id}>
          <Text v="titleS">{p.name}</Text>
          <Text v="bodyS" color="muted">{p.times.map(sayTime).join(', ')}</Text>
          <Button v="ghost" label={`${t('Remove')} ${p.name}`} onPress={() => remove(p.id).then(() => tell(`${t('Removed')} ${p.name}.`))} />
        </Card>
      ))}
      <View style={{ height: 4 }} />
      <Text v="bodyS" color="muted">{t('Kin reminds you, but follow what your doctor or pharmacist told you.')}</Text>
    </Screen>
  );
}
