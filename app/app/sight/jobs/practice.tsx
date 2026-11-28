import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { speak } from '@/lib/sight';
import { practice } from '@/lib/jobs';
import { useListen } from '@/lib/listen';
import { useJobs } from '@/state/jobs';
import { Button, Dots, Header, KinSays, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Interview practice (design J10): Kin asks five questions, listens, and gives one kind tip each time.

export default function Practice() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { apps, matches } = useJobs();
  const job = apps.find((a) => a.id === id)?.job ?? matches.find((m) => m.id === id) ?? null;
  const [history, setHistory] = useState<{ q: string; a: string }[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);

  const next = async (h: { q: string; a: string }[]) => {
    setBusy(true);
    try {
      const line = await practice(job, h);
      setQ(line);
      speak(line);
    } catch {
      setQ(t('I could not think of a question now. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    next([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const listen = useListen((said) => {
    const h = [...history, { q, a: said }];
    setHistory(h);
    next(h);
  });
  const done = history.length >= 5;

  return (
    <Screen footer={done ? <Button label={t('Practise again')} onPress={() => { setHistory([]); next([]); }} /> : <Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Tap and answer')} disabled={busy} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header eyebrow={t('Interview practice')} title={job ? job.title : t('Any job')} />
      <Dots cur={Math.min(history.length, 4)} total={5} />
      {busy ? <ActivityIndicator /> : null}
      {q ? <KinSays text={q} mood={listen.listening ? 'listening' : 'happy'} /> : null}
    </Screen>
  );
}
