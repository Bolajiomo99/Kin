import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { buzz, speak } from '@/lib/sight';
import { canEmail, findReplies, jobsApi } from '@/lib/jobs';
import { stateWords } from '@/lib/jobsPure';
import { useJobs } from '@/state/jobs';
import { addStars } from '@/lib/sightStars';
import { Button, Header, KinSays, Label, Row, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// My applications (design J9): where each one is, and Kin checks your Gmail for employer replies.

export default function Tracker() {
  const t = useT();
  const { apps, setApp } = useJobs();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const tell = (x: string) => {
    setNote(x);
    speak(x);
  };
  const { said } = useLocalSearchParams<{ said?: string }>();
  const sent = apps.filter((a) => a.sentAt);

  const check = async () => {
    if (!canEmail()) return tell(t('Connect your Gmail in Kin settings, and I will read replies for you.'));
    setBusy(true);
    try {
      const found = await findReplies(sent);
      if (!found.length) return tell(t('No new replies yet. Employers can take one or two weeks. I will keep checking.'));
      const lines: string[] = [];
      for (const f of found) {
        const r = await jobsApi.step(f.app.id, { type: 'reply', kind: f.kind, summary: `${f.mail.subject}: ${f.mail.snippet}`.slice(0, 380), at: new Date(f.mail.date || Date.now()).toISOString() }).catch(() => null);
        if (r) setApp(r.app);
        lines.push(f.kind === 'interview' ? `${f.app.job.company || f.app.job.title} ${t('wants to interview you!')}` : f.kind === 'offer' ? `${f.app.job.company || f.app.job.title} ${t('offered you the job!')}` : f.kind === 'rejected' ? `${f.app.job.company || f.app.job.title} ${t('said not this time. Their loss.')}` : `${f.app.job.company || f.app.job.title} ${t('replied')}: ${f.mail.subject}`);
        if (f.kind === 'interview' || f.kind === 'offer') addStars(f.kind === 'offer' ? 10 : 3, f.kind);
      }
      buzz(found.some((f) => f.kind === 'interview' || f.kind === 'offer') ? 'ok' : 'tap');
      tell(lines.join(' '));
    } finally {
      setBusy(false);
    }
  };

  // "Check my job replies" does it straight away.
  const ran = useRef(false);
  useEffect(() => {
    if (!said || ran.current) return;
    ran.current = true;
    useJobs.getState().load().then(() => checkRef.current());
  }, [said]);
  const checkRef = useRef(check);
  checkRef.current = check;

  return (
    <Screen footer={<Button icon="mail" label={busy ? t('Checking…') : t('Check for replies')} disabled={busy} onPress={check} />}>
      <Header eyebrow={t('Find me work')} title={t('My applications')} />
      {note ? <KinSays text={note} /> : null}
      {busy ? <ActivityIndicator /> : null}
      <Label>{`${sent.length} ${t('sent')}`}</Label>
      {sent.map((a) => (
        <Row key={a.id} icon={a.state === 'interview' || a.state === 'offer' ? 'star' : 'send'} iconColor={a.state === 'offer' ? 'mint' : a.state === 'rejected' ? 'lav' : 'sky'} title={a.job.title} sub={`${a.job.company} · ${t(stateWords(a.state))}`} onPress={() => router.push({ pathname: '/sight/jobs/[id]', params: { id: a.id } })} />
      ))}
    </Screen>
  );
}
