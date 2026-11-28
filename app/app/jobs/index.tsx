import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { canEmail, findReplies, jobsApi, writeCv, type JobProfile } from '@/lib/jobs';
import { stateWords } from '@/lib/jobsPure';
import { useJobs } from '@/state/jobs';
import { Bubble, Button, Card, Chip, Header, Input, Label, Note, Row, Screen, Sheet, Toggle } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

// Jobs in the Kin app (Moon Garden look): what you want, your CV, jobs that fit, and your applications.

const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export default function Jobs() {
  const t = useT();
  const { profile, matches, apps, ready, loading, load, setApp } = useJobs();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [cvOpen, setCvOpen] = useState(false);
  const [f, setF] = useState({ name: '', roles: '', skills: '', location: '', remoteOk: true, minPay: '', experienceYears: '', education: '', about: '', email: '', phone: '' });

  useFocusEffect(useCallback(() => void load(), [load]));
  useEffect(() => {
    if (!profile) return;
    setF({
      name: profile.name,
      roles: profile.roles.join(', '),
      skills: profile.skills.join(', '),
      location: profile.location,
      remoteOk: profile.remoteOk,
      minPay: profile.minPay ? String(profile.minPay) : '',
      experienceYears: profile.experienceYears != null ? String(profile.experienceYears) : '',
      education: profile.education,
      about: profile.about,
      email: profile.email ?? '',
      phone: profile.phone ?? '',
    });
    if (!profile.roles.length) setEdit(true);
  }, [profile]);

  const saveProfile = async () => {
    const p: Partial<JobProfile> = {
      name: f.name,
      roles: split(f.roles),
      skills: split(f.skills),
      location: f.location,
      remoteOk: f.remoteOk,
      minPay: f.minPay ? Number(f.minPay) : null,
      experienceYears: f.experienceYears ? Number(f.experienceYears) : null,
      education: f.education,
      about: f.about,
      email: f.email || null,
      phone: f.phone || null,
    };
    await jobsApi.saveProfile(p).catch(() => null);
    await load();
    setEdit(false);
  };

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what);
    try {
      await fn();
    } catch (e) {
      const m = (e as Error).message;
      setMsg(m === 'jobs_not_ready' ? t('Job search is not switched on yet.') : m === 'no_key' ? t('Kin needs credits or your own key for this.') : t('Something went wrong. Try again.'));
    } finally {
      setBusy(null);
    }
  };

  const search = () =>
    run('search', async () => {
      const r = await jobsApi.search();
      await load();
      setMsg(r.speech);
    });

  const makeCv = () =>
    run('cv', async () => {
      if (!profile) return;
      const cv = await writeCv(profile);
      await jobsApi.saveProfile({ cv });
      await load();
      setCvOpen(true);
    });

  const replies = () =>
    run('replies', async () => {
      if (!canEmail()) return setMsg(t('Connect Gmail in settings so Kin can read replies.'));
      const found = await findReplies(apps.filter((a) => a.sentAt));
      for (const x of found) {
        const r = await jobsApi.step(x.app.id, { type: 'reply', kind: x.kind, summary: `${x.mail.subject}: ${x.mail.snippet}`.slice(0, 380) }).catch(() => null);
        if (r) setApp(r.app);
      }
      setMsg(found.length ? found.map((x) => `${x.app.job.company || x.app.job.title}: ${stateWords(x.kind === 'interview' ? 'interview' : x.kind === 'offer' ? 'offer' : x.kind === 'rejected' ? 'rejected' : 'replied')}`).join(' · ') : t('No new replies yet.'));
    });

  if (!profile && loading) {
    return (
      <Screen>
        <Header title={t('Jobs')} />
        <ActivityIndicator />
      </Screen>
    );
  }

  const active = apps.filter((a) => a.state !== 'found' && a.state !== 'skipped');
  return (
    <Screen>
      <Header title={t('Jobs')} />
      {msg ? <Bubble text={msg} /> : null}
      {ready === false ? <Note icon="alert" color="peach" text={t('Job search is not switched on yet.')} /> : null}

      <Card onPress={() => setEdit(true)}>
        <Text v="label">{t('What I want')}</Text>
        <Text v="bodyBold">{profile?.roles.length ? profile.roles.join(', ') : t('Tell Kin what work you want')}</Text>
        {profile?.location || profile?.remoteOk ? <Text v="bodyS" color="textSecondary">{[profile?.location, profile?.remoteOk ? t('or from home') : ''].filter(Boolean).join(' ')}</Text> : null}
      </Card>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button icon="search" label={busy === 'search' ? t('Looking…') : t('Find jobs')} disabled={!!busy || !profile?.roles.length} onPress={search} />
        </View>
        <View style={{ flex: 1 }}>
          <Button v="secondary" icon="file" label={profile?.cv ? t('My CV') : busy === 'cv' ? t('Writing…') : t('Write my CV')} disabled={!!busy || !profile?.roles.length} onPress={() => (profile?.cv ? setCvOpen(true) : makeCv())} />
        </View>
      </View>

      {matches.length ? <Label>{t('Jobs that fit you')}</Label> : null}
      {matches.slice(0, 20).map((m) => (
        <Row key={m.id} icon={m.scam.length ? 'alert' : 'file'} iconColor={m.scam.length ? 'peach' : m.score >= 70 ? 'mint' : 'gold'} title={m.title} sub={m.scam.length ? `${t('Careful')}: ${m.scam[0]}` : `${m.company || m.source} · ${m.location} · ${m.score}%`} onPress={() => router.push({ pathname: '/jobs/[id]', params: { id: m.id } })} />
      ))}

      {active.length ? <Label>{t('My applications')}</Label> : null}
      {active.map((a) => (
        <Row key={a.id} icon={a.state === 'interview' || a.state === 'offer' ? 'star' : 'send'} iconColor="sky" title={a.job.title} sub={t(stateWords(a.state))} onPress={() => router.push({ pathname: '/jobs/[id]', params: { id: a.id } })} />
      ))}
      {active.some((a) => a.sentAt) ? <Button v="secondary" icon="mail" label={busy === 'replies' ? t('Checking…') : t('Check for replies')} disabled={!!busy} onPress={replies} /> : null}

      <Sheet visible={edit} onClose={() => setEdit(false)} title={t('What I want')}>
        <Input label={t('Full name')} value={f.name} onChangeText={(x) => setF({ ...f, name: x })} icon="user" />
        <Input label={t('Work I want (commas)')} value={f.roles} onChangeText={(x) => setF({ ...f, roles: x })} icon="file" />
        <Input label={t('My skills (commas)')} value={f.skills} onChangeText={(x) => setF({ ...f, skills: x })} icon="star" />
        <Input label={t('City')} value={f.location} onChangeText={(x) => setF({ ...f, location: x })} icon="pin" />
        <Toggle value={f.remoteOk} onChange={(v) => setF({ ...f, remoteOk: v })} label={t('I can work from home')} />
        <Input label={t('Years of experience')} value={f.experienceYears} onChangeText={(x) => setF({ ...f, experienceYears: x.replace(/\D/g, '') })} keyboardType="number-pad" />
        <Input label={t('Lowest monthly pay (naira)')} value={f.minPay} onChangeText={(x) => setF({ ...f, minPay: x.replace(/\D/g, '') })} keyboardType="number-pad" icon="wallet" />
        <Input label={t('Education')} value={f.education} onChangeText={(x) => setF({ ...f, education: x })} icon="book" />
        <Input label={t('About me')} value={f.about} onChangeText={(x) => setF({ ...f, about: x })} multiline />
        <Input label={t('Email')} value={f.email} onChangeText={(x) => setF({ ...f, email: x })} keyboardType="email-address" icon="mail" />
        <Input label={t('Phone')} value={f.phone} onChangeText={(x) => setF({ ...f, phone: x })} keyboardType="phone-pad" icon="phone" />
        <Button label={t('Save')} onPress={saveProfile} />
      </Sheet>

      <Sheet visible={cvOpen} onClose={() => setCvOpen(false)} title={t('My CV')}>
        <Text v="bodyS" selectable>
          {profile?.cv ?? ''}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label={busy === 'cv' ? t('Writing…') : t('Write it again')} icon="sparkles" onPress={makeCv} />
        </View>
      </Sheet>
    </Screen>
  );
}
