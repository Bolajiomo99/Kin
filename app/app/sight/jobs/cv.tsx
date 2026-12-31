import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { buzz, explain, speak, quiet, whyNot } from '@/lib/sight';
import { jobsApi, writeCv } from '@/lib/jobs';
import { useListen } from '@/lib/listen';
import { useJobs } from '@/state/jobs';
import { Button, Card, Header, KinSays, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Your CV (design J3): Kin writes it from your answers, reads it to you, and changes anything you say.

export default function Cv() {
  const t = useT();
  const profile = useJobs((s) => s.profile);
  const [cv, setCv] = useState(profile?.cv ?? '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const write = async (change = '') => {
    if (!profile) return;
    setBusy(true);
    setNote(change ? t('Changing it…') : t('Writing your CV…'));
    try {
      const text = await writeCv(profile, change ? `The current CV is below. Make this change: ${change}\n\n${cv}` : '');
      setCv(text);
      await jobsApi.saveProfile({ cv: text });
      await useJobs.getState().load();
      buzz('ok');
      setNote(t('Done. Tap “Read it to me” to hear it.'));
      speak(t('Your CV is ready. Do you want me to read it?'));
    } catch (e) {
      setNote(explain(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!profile) {
      const e = useJobs.getState().error;
      const line = e ? whyNot(e) : t('Tell me about yourself first. Open Find me work, then Let’s start.');
      setNote(line);
      speak(line);
    } else if (!profile.cv) write();
    else speak(t('Your CV is ready. Touch Read it to me to hear it.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = useListen((said) => write(said));

  return (
    <Screen>
      <Header eyebrow={t('Find me work')} title={t('My CV')} />
      {note ? <KinSays text={note} mood={busy ? 'thinking' : 'happy'} /> : null}
      {busy ? <ActivityIndicator size="large" /> : null}
      {cv ? (
        <>
          <Button icon="volume" label={t('Read it to me')} onPress={() => speak(cv)} />
          <Button v="secondary" icon="mic" label={change.listening ? t('Listening… tap when done') : t('Change something')} hint={t('Say what to change, like “add that I speak Hausa”')} onPress={() => (change.listening ? change.stop() : change.start())} />
          <Button v="ghost" label={t('Stop reading')} onPress={quiet} />
          <Card>
            <Text v="bodyS" selectable>
              {cv}
            </Text>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
