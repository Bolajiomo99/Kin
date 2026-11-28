import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { ApiError } from '@/lib/api';
import { proveItsYou } from '@/lib/sight';
import { canEmail, emailApplication, jobsApi, writeLetter, type Application, type Route } from '@/lib/jobs';
import { stateWords } from '@/lib/jobsPure';
import { useJobs } from '@/state/jobs';
import { Bubble, Button, Card, Header, Label, Note, Screen, Steps } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

// One job in the Kin app: Kin writes the letter, you read it, you say yes with your fingerprint,
// and Kin sends it from your Gmail or opens the job's own page with the letter copied.

export default function Job() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { matches, apps, profile, setApp, load } = useJobs();
  const match = useMemo(() => matches.find((m) => m.id === id), [matches, id]);
  const [app, setLocal] = useState<Application | null>(apps.find((a) => a.id === id) ?? null);
  const [route, setRoute] = useState<Route | null>(null);
  const [letter, setLetter] = useState(app?.letter ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const job = app?.job ?? match;
  const keep = (a: Application) => {
    setLocal(a);
    setApp(a);
  };

  if (!job) {
    return (
      <Screen>
        <Header title={t('Job')} />
        <Note icon="alert" color="peach" text={t('This job is no longer here.')} />
      </Screen>
    );
  }

  const draft = async (text?: string) => {
    if (!profile?.cv) return setMsg(t('Write your CV first, on the Jobs page.'));
    setBusy(true);
    try {
      let s = app;
      if (!s) {
        const r = await jobsApi.start(job.id);
        setRoute(r.route);
        s = r.app;
      }
      const body = text ?? (await writeLetter(profile, job));
      const r = await jobsApi.step(s.id, { type: 'draft', cv: profile.cv, letter: body });
      keep(r.app);
      setLetter(body);
    } catch (e) {
      const m = e instanceof ApiError ? e.message : (e as Error).message;
      setMsg(m === 'scam_job' ? t('This looks like a scam job, so Kin will not apply.') : m === 'no_key' ? t('Kin needs credits or your own key for this.') : t('Could not write it. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (!app) return;
    const where = route ?? (await jobsApi.start(job.id)).route;
    setRoute(where);
    const proof = await proveItsYou(`${t('Apply for')} ${job.title}`);
    if (!proof.ok || !proof.method) return setMsg(t('Kin needs your fingerprint before sending.'));
    setBusy(true);
    try {
      keep((await jobsApi.step(app.id, { type: 'confirm', method: proof.method })).app);
      if (where.via === 'email') {
        if (!canEmail()) return setMsg(t('Connect Gmail in settings so Kin can send from your email.'));
        await emailApplication(where.to, job, app.letter, app.cv, profile?.name ?? '');
        keep((await jobsApi.step(app.id, { type: 'sent', via: 'email', to: where.to })).app);
        setMsg(`${t('Sent to')} ${where.to}. ${t('Kin will watch for a reply.')}`);
      } else {
        await Clipboard.setStringAsync(app.letter);
        setMsg(t('Your letter is copied. Paste it on their page, then tap “I sent it”.'));
        await Linking.openURL(where.to);
      }
    } catch (e) {
      setMsg(e instanceof ApiError && e.message === 'yes_expired' ? t('Please confirm again.') : t('It did not send. Nothing went out.'));
    } finally {
      setBusy(false);
    }
  };

  const st = app?.state ?? 'found';
  return (
    <Screen>
      <Header title={job.title} />
      <Text v="bodyS" color="textSecondary">{[job.company, job.location, job.salary].filter(Boolean).join(' · ')}</Text>
      {msg ? <Bubble text={msg} /> : null}
      {match?.scam.length ? <Note icon="alert" color="peach" text={`${t('Careful')}: ${match.scam.join(', ')}. ${t('Real jobs never ask you to pay.')}`} /> : null}
      {match?.why.length ? <Note icon="check" color="mint" text={`${t('Fits because')}: ${match.why.join(', ')}`} /> : null}
      <Card>
        <Text v="bodyS">{job.snippet}</Text>
      </Card>
      <Button v="secondary" icon="globe" label={t('Open the job page')} onPress={() => Linking.openURL(job.link)} />
      {busy ? <ActivityIndicator /> : null}

      {match?.scam.length ? null : st === 'found' || st === 'skipped' ? (
        <>
          <Steps items={[t('Kin writes your letter'), t('You read it'), t('You confirm with your fingerprint'), t('Kin sends it')]} />
          <Button icon="sparkles" label={t('Write my letter')} disabled={busy} onPress={() => draft()} />
          <Button v="secondary" label={t('Not for me')} onPress={async () => { await jobsApi.skip(job.id).catch(() => {}); await load(); router.back(); }} />
        </>
      ) : st === 'drafted' || st === 'confirmed' ? (
        <>
          <Label>{t('Your letter')}</Label>
          <Card>
            <Text v="bodyS" selectable>{letter || app?.letter}</Text>
          </Card>
          <Button v="secondary" icon="sparkles" label={t('Write it again')} disabled={busy} onPress={() => draft()} />
          <Button icon="send" label={t('Confirm and send')} disabled={busy} onPress={send} />
          {route?.via === 'form' && st === 'confirmed' ? (
            <Button
              v="secondary"
              icon="check"
              label={t('I sent it')}
              onPress={async () => {
                const r = await jobsApi.step(app!.id, { type: 'sent', via: 'form', to: route.to }).catch(() => null);
                if (r) keep(r.app);
                else setMsg(t('Please confirm again first.'));
              }}
            />
          ) : null}
        </>
      ) : (
        <Card tint={st === 'interview' || st === 'offer' ? 'mint' : 'sky'}>
          <Text v="bodyBold">{t(stateWords(st))}</Text>
          {app?.sentAt ? <Text v="tiny" color="textSecondary">{`${t('Sent')} ${new Date(app.sentAt).toDateString()}`}</Text> : null}
          {app?.replies.map((r) => (
            <Text key={r.at} v="bodyS">{r.summary}</Text>
          ))}
        </Card>
      )}
    </Screen>
  );
}
