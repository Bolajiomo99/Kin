import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { speak, buzz, proveItsYou } from '@/lib/sight';
import { SAY_LINES } from '@/lib/voiceIdPure';
import { canLearnVoice, sampleVoice, useVoices } from '@/state/voice';
import { useSettings } from '@/state/settings';
import { KinOverlay } from '../../modules/kin-overlay';
import { Button, Card, Dots, Header, Hero, Input, KinBig, KinSays, Label, Meter, Row, Screen, Steps, Text, Toggle } from '@/ui/sight/kit';
import { useT } from '@/i18n';
import { IphoneKin } from '@/ui/IphoneKin';

// "Hey Kin" answers only you (design V1–V8). Kin learns your voice from three short sentences,
// checks they sound like one person, and keeps the fingerprint on this phone only.
// Family voices can be added too: they can chat and play, but never touch money or private things.

type Step = 'home' | 'intro' | 'say' | 'saved' | 'try' | 'family';

export default function VoiceSetup() {
  // iPhones don't let Kin listen for its name, so Siri does it there.
  return Platform.OS === 'ios' ? <IphoneKin /> : <TeachVoice />;
}

function TeachVoice() {
  const t = useT();
  const voices = useVoices((s) => s.voices);
  const wake = useSettings((s) => s.wake);
  const owner = voices.find((v) => v.role === 'owner');
  const [step, setStep] = useState<Step>(owner ? 'home' : 'intro');
  const [role, setRole] = useState<'owner' | 'family'>('owner');
  const [name, setName] = useState('');
  const [at, setAt] = useState(0);
  const [samples, setSamples] = useState<number[][]>([]);
  const [recording, setRecording] = useState(false);
  const [note, setNote] = useState('');
  const [heard, setHeard] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  const say = (s: string) => {
    setNote(s);
    speak(s);
  };

  useEffect(() => {
    if (step === 'intro') say(t('I will learn your voice, so "Hey Kin" wakes me only for you. Say three short sentences. Your voice stays on this phone.'));
    if (step === 'say') say(`${t('Say this')}: ${SAY_LINES[at]}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, at]);

  // While trying "Hey Kin", tell them who Kin heard.
  useEffect(() => {
    if (step !== 'try' || !KinOverlay) return;
    const sub = KinOverlay.addListener('onEvent', (e) => {
      if (e.type === 'wake') {
        const who = KinOverlay?.lastWake?.().who ?? null;
        setHeard(who);
        buzz('ok');
        say(who ? `${t('I heard you')}, ${who}! ${t('That is your voice.')}` : t('I heard "Hey Kin".'));
      } else if (e.type === 'wakeStranger') {
        setHeard('?');
        buzz('warn');
        say(t('Someone said "Hey Kin", but it was not a voice I know, so I stayed asleep.'));
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const start = (r: 'owner' | 'family') => {
    setRole(r);
    setSamples([]);
    setAt(0);
    setStep('say');
  };

  const record = async () => {
    if (recording) return;
    setRecording(true);
    buzz('tap');
    try {
      const v = await sampleVoice(4);
      if (!alive.current) return;
      if (!v) return say(t('I could not hear enough. Speak a little longer, in a normal voice.'));
      const next = [...samples];
      next[at] = v;
      setSamples(next);
      if (at < SAY_LINES.length - 1) {
        buzz('ok');
        setAt(at + 1);
        return;
      }
      const r = useVoices.getState().add(role === 'owner' ? name || t('Me') : name || t('Family'), role, next);
      if (!r.ok) {
        buzz('warn');
        setAt(r.redo);
        say(`${t('That one did not sound like the others. Please say it again')}: ${SAY_LINES[r.redo]}`);
        return;
      }
      buzz('ok');
      setStep('saved');
      say(role === 'owner' ? t('Done! I know your voice now. Only you can wake me with "Hey Kin".') : `${t('Saved')} ${name || t('Family')}. ${t('They can chat and play, but cannot touch money or private things.')}`);
    } catch (e) {
      const m = (e as Error).message;
      say(m === 'no_mic' ? t('I need the microphone to learn your voice. Please allow it in settings.') : t('This phone needs the newest Kin app to learn voices. Please update Kin.'));
    } finally {
      if (alive.current) setRecording(false);
    }
  };

  if (!canLearnVoice()) {
    return (
      <Screen>
        <Header title={t('Your voice')} />
        <KinSays text={t('This phone needs the newest Kin app to learn your voice. Update Kin, then come back.')} mood="thinking" />
      </Screen>
    );
  }

  if (step === 'intro')
    return (
      <Screen footer={<Button icon="mic" label={t('Start')} onPress={() => start('owner')} />}>
        <Header eyebrow={t('Your voice')} title={t('Teach Kin your voice')} />
        <View style={{ alignItems: 'center', marginVertical: 8 }}>
          <KinBig mood="listening" size={150} />
        </View>
        <Steps items={[[t('Say 3 short sentences'), t('About 4 seconds each'), 'gold'], [t('Kin checks they match'), t('So a cough or noise is not saved'), 'mint'], [t('Only you wake Kin'), t('Others are politely ignored'), 'lav']]} />
        <Input label={t('What should Kin call you?')} value={name} onChangeText={setName} icon="person" />
        <Text v="bodyS" center>{t('Your voice fingerprint stays on this phone. It is never sent anywhere.')}</Text>
      </Screen>
    );

  if (step === 'say')
    return (
      <Screen footer={<Button icon="mic" label={recording ? t('Listening…') : t('Tap, then speak')} onPress={record} disabled={recording} />}>
        <Header eyebrow={role === 'owner' ? t('Your voice') : t('Family voice')} title={`${t('Sentence')} ${at + 1} ${t('of')} 3`} />
        <Dots cur={at} total={3} />
        <Card tint="gold" style={{ marginVertical: 16, paddingVertical: 28 }}>
          <Text v="titleM" center accessibilityLiveRegion="polite">
            “{SAY_LINES[at]}”
          </Text>
        </Card>
        <Meter pct={recording ? 100 : (samples.filter(Boolean).length / 3) * 100} label={recording ? t('Listening') : t('Ready')} tint={recording ? 'pink' : 'mint'} />
        {note ? <KinSays text={note} mood={recording ? 'listening' : 'happy'} /> : null}
      </Screen>
    );

  if (step === 'saved')
    return (
      <Screen footer={<Button icon="wave" label={t('Try “Hey Kin”')} onPress={() => setStep('try')} />}>
        <Header title={t('Saved')} />
        <View style={{ alignItems: 'center', marginVertical: 12 }}>
          <KinBig mood="happy" size={160} />
        </View>
        <KinSays text={note} />
        <Button v="secondary" label={t('Done')} onPress={() => setStep('home')} />
      </Screen>
    );

  if (step === 'try')
    return (
      <Screen footer={<Button v="secondary" label={t('Done')} onPress={() => setStep('home')} />}>
        <Header title={t('Try “Hey Kin”')} sub={wake.enabled ? t('Lock the screen or go home, then say “Hey Kin”.') : t('Switch on “Hey Kin” first.')} />
        {!wake.enabled ? <Button icon="wave" label={t('Switch on “Hey Kin”')} onPress={() => useSettings.getState().set({ wake: { ...wake, enabled: true } })} /> : null}
        <View style={{ alignItems: 'center', marginVertical: 12 }}>
          <KinBig mood={heard === '?' ? 'alert' : heard ? 'happy' : 'sleepy'} size={150} />
        </View>
        <KinSays text={note || t('I am listening for “Hey Kin”.')} mood={heard === '?' ? 'alert' : 'listening'} />
      </Screen>
    );

  if (step === 'family')
    return (
      <Screen footer={<Button icon="mic" label={t('Teach their voice')} disabled={!name.trim()} onPress={() => start('family')} />}>
        <Header eyebrow={t('Family voices')} title={t('Add someone you trust')} />
        <KinSays text={t('Hand the phone to them. They can chat with me, read and play. They cannot send money, read private messages or change settings.')} />
        <Input label={t('Their name')} value={name} onChangeText={setName} icon="person" />
      </Screen>
    );

  // Home: who Kin knows, and the switches.
  return (
    <Screen>
      <Header eyebrow={t('Your voice')} title={t('“Hey Kin” only for you')} />
      <Hero big={owner ? t('Kin knows your voice') : t('Not set up yet')} small={owner ? `${voices.length} ${voices.length === 1 ? t('voice') : t('voices')}` : undefined} tint={owner ? 'mint' : 'peach'} />
      <Card row>
        <View style={{ flex: 1 }}>
          <Text v="titleS">{t('Only answer voices I know')}</Text>
          <Text v="bodyS">{t('Strangers saying “Hey Kin” are ignored')}</Text>
        </View>
        <Toggle value={wake.onlyMyVoice} onChange={(v) => useSettings.getState().set({ wake: { ...wake, onlyMyVoice: v } })} />
      </Card>
      <Label>{t('Voices')}</Label>
      {voices.map((v) => (
        <Row
          key={v.name}
          icon={v.role === 'owner' ? 'star' : 'people'}
          iconColor={v.role === 'owner' ? 'gold' : 'lav'}
          title={v.name}
          sub={v.role === 'owner' ? t('You: can do everything') : t('Family: chat, read and play only')}
          right={
            <Button
              v="ghost"
              label={t('Remove')}
              onPress={async () => {
                if (v.role === 'owner' && !(await proveItsYou(t('Remove your voice'))).ok) return;
                useVoices.getState().remove(v.name);
                speak(`${t('Removed')} ${v.name}.`);
              }}
            />
          }
        />
      ))}
      <Button icon="mic" label={owner ? t('Teach my voice again') : t('Teach Kin my voice')} onPress={() => setStep('intro')} />
      {owner ? (
        <Button
          v="secondary"
          icon="people"
          label={t('Add a family voice')}
          onPress={() => {
            setName('');
            setStep('family');
          }}
        />
      ) : null}
      {owner ? <Button v="secondary" icon="wave" label={t('Try “Hey Kin”')} onPress={() => setStep('try')} /> : null}
      <Card tint="sky">
        <Text v="titleS">{t('If Kin does not know the voice')}</Text>
        <Text v="bodyS">{t('For money and private things, Kin still asks for your fingerprint or tap pattern. A voice alone is never enough to send money.')}</Text>
      </Card>
      {voices.length ? (
        <Button
          v="danger"
          label={t('Forget all voices')}
          onPress={async () => {
            if (!(await proveItsYou(t('Forget all voices'))).ok) return;
            useVoices.getState().forgetAll();
            speak(t('I forgot all voices. Anyone can wake me again.'));
            router.back();
          }}
        />
      ) : null}
    </Screen>
  );
}
