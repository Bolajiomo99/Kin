import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { ApiError } from '@/lib/api';
import { buzz, proveItsYou, quiet, speak } from '@/lib/sight';
import { canEmail, emailApplication, jobsApi, writeLetter, type Application, type Route } from '@/lib/jobs';
import { stateWords } from '@/lib/jobsPure';
import { speakerRole } from '@/state/voice';
import { useJobs } from '@/state/jobs';
import { useEveryday } from '@/state/everyday';
import { Button, Card, Header, KinSays, Label, Quote, Screen, Steps, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// One job (designs J5–J8): hear it, let Kin write the letter, hear the letter, say yes with your
// fingerprint, and Kin sends it from your Gmail (or walks you through the job's own page).
// Nothing is sent without that yes, and the server refuses to mark it sent otherwise.

export default function JobDetails() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { matches, apps, profile, setApp } = useJobs();
  const match = useMemo(() => matches.find((m) => m.id === id), [matches, id]);
  const [app, setLocal] = useState<Application | null>(apps.find((a) => a.id === id) ?? null);
  const [route, setRoute] = useState<Route | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const job = app?.job ?? match;

  const tell = (x: string) => {
    setNote(x);
    speak(x);
  };
  const keep = (a: Application) => {
    setLocal(a);
    setApp(a);
  };

  useEffect(() => {
    if (!job) return;
    if (match?.scam.length) tell(`${t('Careful. This job')} ${match.scam.join(', ')}. ${t('Real jobs never ask you to pay. I will not apply to it.')}`);
    else if (!app) tell(`${job.title}${job.company ? `, ${job.company}` : ''}, ${job.location}. ${match?.why.length ? `${t('It fits because')}: ${match.why.join(', ')}.` : ''} ${t('Shall I write your letter?')}`);
    else tell(`${job.title}. ${t(stateWords(app.state))}.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!job) {
    return (
      <Screen>
        <Header title={t('Job')} />
        <KinSays text={t('I cannot find that job any more.')} />
      </Screen>
    );
  }

  const draft = async () => {
    if (!profile?.cv) return router.push('/sight/jobs/cv');
    setBusy(true);
    tell(t('Writing your letter…'));
    try {
      const started = app ? { app, route: route ?? null } : await jobsApi.start(job.id);
      if (started.route) setRoute(started.route);
      const letter = await writeLetter(profile, job);
      const r = await jobsApi.step(started.app.id, { type: 'draft', cv: profile.cv, letter });
      keep(r.app);
      buzz('ok');
      tell(`${t('Here is your letter.')} ${letter}`);
    } catch (e) {
      const m = e instanceof ApiError ? e.message : (e as Error).message;
      tell(m === 'scam_job' ? t('This looks like a scam job, so I will not apply.') : m === 'no_key' ? t('Kin needs credits or your own key to write this.') : t('I could not write it now. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (!app) return;
    if (speakerRole() === 'family') return tell(t('Only the owner of this phone can send applications.'));
    const where = route ?? (await jobsApi.start(job.id)).route;
    setRoute(where);
    const proof = await proveItsYou(`${t('Apply for')} ${job.title}`);
    if (!proof.ok || !proof.method) return tell(t('I need your fingerprint or tap rhythm before I send anything.'));
    setBusy(true);
    try {
      const c = await jobsApi.step(app.id, { type: 'confirm', method: proof.method });
      keep(c.app);
      if (where.via === 'email') {
        if (!canEmail()) {
          setBusy(false);
          return tell(t('Connect your Gmail in Kin settings first, so I can send it from your own email.'));
        }
        await emailApplication(where.to, job, app.letter, app.cv, profile?.name ?? '');
        const s = await jobsApi.step(app.id, { type: 'sent', via: 'email', to: where.to });
        keep(s.app);
        useEveryday.getState().did('jobs', `We applied for ${job.title}.`);
        buzz('ok');
        tell(`${t('Sent! I emailed your application to')} ${job.company || where.to}. ${t('I will watch for their reply.')}`);
      } else {
        await Clipboard.setStringAsync(app.letter);
        tell(t('This job uses its own page. I copied your letter. The page will open; I will mark it sent when you come back and say it went through.'));
        await Linking.openURL(where.to);
      }
    } catch (e) {
      const m = e instanceof ApiError ? e.message : '';
      tell(m === 'yes_expired' ? t('That took too long, so please say yes again.') : t('It did not send. Nothing went out. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const formDone = async () => {
    if (!app || !route) return;
    const s = await jobsApi.step(app.id, { type: 'sent', via: 'form', to: route.to }).catch((e) => (e instanceof ApiError && e.message === 'yes_expired' ? 'expired' : null));
    if (s === 'expired') return tell(t('Please say yes again first, then try once more.'));
    if (!s || typeof s === 'string') return tell(t('I could not save that. Try again.'));
    keep(s.app);
    useEveryday.getState().did('jobs', `We applied for ${job.title}.`);
    buzz('ok');
    tell(t('Great, it is marked as sent. I will help you track it.'));
  };

  const st = app?.state ?? 'found';
  return (
    <Screen>
      <Header eyebrow={app ? t(stateWords(st)) : t('A job for you')} title={job.title} sub={[job.company, job.location, job.salary].filter(Boolean).join(' · ')} />
      {note ? <KinSays text={note.length > 260 ? `${note.slice(0, 260)}…` : note} mood={match?.scam.length ? 'alert' : busy ? 'thinking' : 'happy'} /> : null}
      {busy ? <ActivityIndicator size="large" /> : null}
      <Card>
        <Text v="bodyS">{job.snippet}</Text>
      </Card>
      <Button v="ghost" icon="volume" label={t('Read the job to me')} onPress={() => speak(`${job.title}. ${job.company}. ${job.snippet}`)} />

      {match?.scam.length ? (
        <Button v="secondary" label={t('Skip this job')} onPress={async () => { await jobsApi.skip(job.id).catch(() => {}); await useJobs.getState().load(); router.back(); }} />
      ) : st === 'found' || st === 'skipped' ? (
        <>
          <Steps items={[[t('Kin writes your letter'), '', 'gold'], [t('You hear it'), '', 'mint'], [t('You say yes'), t('With your fingerprint'), 'lav'], [t('Kin sends it'), '', 'sky']]} />
          <Button icon="doc" label={t('Write my letter')} disabled={busy} onPress={draft} />
          <Button v="secondary" label={t('Not for me')} onPress={async () => { await jobsApi.skip(job.id).catch(() => {}); await useJobs.getState().load(); router.back(); }} />
        </>
      ) : st === 'drafted' || st === 'confirmed' ? (
        <>
          <Label>{t('Your letter')}</Label>
          <Quote text={app!.letter} tint="gold" />
          <Button v="ghost" icon="volume" label={t('Read my letter')} onPress={() => speak(app!.letter)} />
          <Button v="ghost" label={t('Stop reading')} onPress={quiet} />
          <Button v="secondary" icon="doc" label={t('Write it again')} disabled={busy} onPress={draft} />
          <Button icon="finger" label={t('Yes, send it')} hint={t('Kin asks for your fingerprint first')} disabled={busy} onPress={send} />
          {route?.via === 'form' && st === 'confirmed' ? <Button v="secondary" icon="check" label={t('I sent it on their page')} onPress={formDone} /> : null}
        </>
      ) : (
        <>
          <Card tint={st === 'offer' || st === 'interview' ? 'mint' : 'sky'}>
            <Text v="titleS">{t(stateWords(st))}</Text>
            {app?.sentAt ? <Text v="bodyS">{`${t('Sent')} ${new Date(app.sentAt).toDateString()}`}</Text> : null}
            {app?.replies.map((r) => (
              <Text key={r.at} v="bodyS">{`${new Date(r.at).toDateString()}: ${r.summary}`}</Text>
            ))}
          </Card>
          {st === 'interview' ? <Button icon="mic" label={t('Practise for this interview')} onPress={() => router.push({ pathname: '/sight/jobs/practice', params: { id: job.id } })} /> : null}
        </>
      )}
    </Screen>
  );
}
