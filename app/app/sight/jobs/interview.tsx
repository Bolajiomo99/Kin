import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { buzz, speak, spokenAmount } from '@/lib/sight';
import { jobsApi, type JobProfile } from '@/lib/jobs';
import { INTERVIEW, answerToPatch } from '@/lib/jobsPure';
import { useListen } from '@/lib/listen';
import { useJobs } from '@/state/jobs';
import { Button, Dots, Header, Input, KinSays, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Getting to know you (design J2): eight questions by voice (or typing). Each answer is saved
// as you go, so you can stop and come back.

export default function JobInterview() {
  const t = useT();
  const [i, setI] = useState(0);
  const [typed, setTyped] = useState('');
  const patch = useRef<Partial<JobProfile>>({});
  const q = INTERVIEW[i];

  useEffect(() => {
    speak(t(q.q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  const answer = async (said: string) => {
    if (!said.trim()) return;
    Object.assign(patch.current, answerToPatch(q.key, said, spokenAmount));
    setTyped('');
    buzz('tap');
    if (i < INTERVIEW.length - 1) return setI(i + 1);
    await jobsApi.saveProfile(patch.current).catch(() => null);
    await useJobs.getState().load();
    buzz('ok');
    speak(t('Thank you! Now I will write your CV.'));
    router.replace('/sight/jobs/cv');
  };

  const listen = useListen(answer);

  return (
    <Screen
      footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Tap and answer')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}
    >
      <Header eyebrow={t('Getting to know you')} title={`${t('Question')} ${i + 1} ${t('of')} ${INTERVIEW.length}`} />
      <Dots cur={i} total={INTERVIEW.length} />
      <KinSays text={t(q.q)} mood={listen.listening ? 'listening' : 'happy'} />
      <Input label={t('Or type it')} value={typed} onChangeText={setTyped} onSubmitEditing={() => answer(typed)} returnKeyType="next" multiline={q.key === 'about'} />
      <Button v="secondary" label={t('Next')} disabled={!typed.trim()} onPress={() => answer(typed)} />
      <Button v="ghost" label={t('Skip this one')} onPress={() => answer('skip')} />
    </Screen>
  );
}
