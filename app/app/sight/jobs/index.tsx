import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { buzz, speak, whyNot } from '@/lib/sight';
import { jobsApi } from '@/lib/jobs';
import { stateWords } from '@/lib/jobsPure';
import { useJobs } from '@/state/jobs';
import { Button, Card, Header, KinBig, KinSays, Label, Row, Screen, Steps, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Find me work (design J1/J4): Kin gets to know you once, then finds jobs that fit, warns about
// scam jobs, writes your letters and sends them only when you say yes.

export default function Jobs() {
  const t = useT();
  const { profile, matches, apps, loading, ready, load } = useJobs();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const tell = (x: string) => {
    setNote(x);
    speak(x);
  };

  useFocusEffect(
    useCallback(() => {
      load().then(() => {
        const j = useJobs.getState();
        if (j.error) tell(whyNot(j.error));
        else if (j.ready === false && j.profile?.roles.length) speak(t('Job search is not switched on yet. You can still write your C V and practise an interview.'));
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, t]),
  );

  const search = async () => {
    setBusy(true);
    tell(t('Looking for jobs that fit you…'));
    try {
      const r = await jobsApi.search();
      await load();
      buzz(r.best ? 'ok' : 'tap');
      tell(r.speech);
    } catch (e) {
      const m = (e as Error).message;
      tell(m === 'needs_profile' ? t('Tell me what work you want first.') : whyNot(e));
    } finally {
      setBusy(false);
    }
  };

  if (!profile && loading) {
    return (
      <Screen>
        <Header title={t('Find me work')} />
        <ActivityIndicator size="large" />
      </Screen>
    );
  }

  // First time: meet the job helper.
  if (!profile?.roles.length) {
    return (
      <Screen footer={<Button icon="mic" label={t('Let’s start')} onPress={() => router.push('/sight/jobs/interview')} />}>
        <Header eyebrow={t('Find me work')} title={t('Kin will help you find a job')} />
        {note ? <KinSays text={note} /> : <KinBig mood="happy" size={140} />}
        <Steps
          items={[
            [t('Tell Kin about you'), t('8 short questions, by voice'), 'gold'],
            [t('Kin writes your CV'), t('You hear it and change anything'), 'mint'],
            [t('Kin finds jobs every day'), t('And warns you about scam jobs'), 'sky'],
            [t('You say yes, Kin applies'), t('Nothing is sent without your fingerprint'), 'lav'],
          ]}
        />
      </Screen>
    );
  }

  const active = apps.filter((a) => !['skipped', 'found'].includes(a.state));
  return (
    <Screen>
      <Header eyebrow={t('Find me work')} title={`${t('Jobs for')} ${profile.name.split(' ')[0] || t('you')}`} />
      {note ? <KinSays text={note} /> : null}
      <Button icon="search" label={busy ? t('Looking…') : t('Find new jobs')} disabled={busy || ready === false} onPress={search} />
      {ready === false ? <Text v="bodyS">{t('Job search is not switched on yet.')}</Text> : null}

      {matches.length ? <Label>{t('Jobs that fit you')}</Label> : null}
      {matches.slice(0, 15).map((m) => (
        <Row
          key={m.id}
          icon={m.scam.length ? 'alert' : 'job'}
          iconColor={m.scam.length ? 'coral' : m.score >= 70 ? 'mint' : 'gold'}
          title={m.title}
          sub={m.scam.length ? `${t('Careful')}: ${m.scam[0]}` : `${m.company || m.source} · ${m.location}`}
          onPress={() => router.push({ pathname: '/sight/jobs/[id]', params: { id: m.id } })}
        />
      ))}
      {!matches.length && !busy ? (
        <Card>
          <Text v="body">{t('No new jobs waiting. Tap “Find new jobs” and I will look.')}</Text>
        </Card>
      ) : null}

      {active.length ? <Label>{t('Your applications')}</Label> : null}
      {active.slice(0, 6).map((a) => (
        <Row key={a.id} icon={a.state === 'interview' || a.state === 'offer' ? 'star' : 'send'} iconColor={a.state === 'rejected' ? 'lav' : 'sky'} title={a.job.title} sub={stateWords(a.state)} onPress={() => router.push({ pathname: '/sight/jobs/[id]', params: { id: a.id } })} />
      ))}
      {active.length ? <Button v="secondary" icon="mail" label={t('Check for replies')} onPress={() => router.push('/sight/jobs/tracker')} /> : null}

      <Label>{t('More')}</Label>
      <Row icon="mic" iconColor="pink" title={t('Practise an interview')} sub={t('Kin asks, you answer, Kin helps')} onPress={() => router.push('/sight/jobs/practice')} />
      <Row icon="doc" iconColor="gold" title={t('My CV')} sub={profile.cv ? t('Hear it or change it') : t('Not written yet')} onPress={() => router.push('/sight/jobs/cv')} />
      <Row icon="user" iconColor="lav" title={t('What I want')} sub={profile.roles.join(', ')} onPress={() => router.push('/sight/jobs/interview')} />
    </Screen>
  );
}
