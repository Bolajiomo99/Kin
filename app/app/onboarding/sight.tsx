import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { useFonts } from 'expo-font';
import { Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Manrope_600SemiBold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { Camera } from 'expo-camera';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { applyDirection } from '@/lib/language';
import { useListen } from '@/lib/listen';
import { buzz, saysNo, saysYes, speakAndWait, useTell } from '@/lib/sight';
import { nameIn } from '@/lib/sightDayPure';
import { usePet } from '@/state/pet';
import { useSettings } from '@/state/settings';
import { Button, Header, Input, KinBig, KinSays, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Setting up Kin Sight by voice. One big button at the bottom does everything, and Kin says each
// step first, including what the phone's own permission box will look like.

type Step = 'name' | 'check' | 'allow' | 'people';

const BOX =
  Platform.OS === 'ios'
    ? 'Your phone will show a box in the middle of the screen. Choose Allow in it. If you use VoiceOver, it will read the choices to you.'
    : 'Your phone will show a box in the lower half of the screen. The top choice in it allows it. If you use TalkBack, it will read the choices to you.';

export default function SightSetup() {
  const t = useT();
  useFonts({ Fredoka_600SemiBold, Fredoka_700Bold, Manrope_600SemiBold, Manrope_800ExtraBold });
  const set = useSettings((s) => s.set);
  const [step, setStep] = useState<Step>('name');
  const [name, setName] = useState(useSettings.getState().userName);
  const [note, tell] = useTell();
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    tell(t('Welcome to Kin Sight. I will set everything up with you by voice. There is one big button across the bottom of the screen. Touch it once and it works. First, tell me your name. Touch the button now.'));
    return () => void (alive.current = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const gotName = (n: string) => {
    if (!n) return tell(t('I did not get a name. Touch the button and say just your name.'));
    setName(n);
    setStep('check');
    tell(`${t('Is your name')} ${n}? ${t('Touch the button and say yes or no.')}`);
  };

  const keepName = () => {
    set({ userName: name.trim() });
    buzz('ok');
    setStep('allow');
    tell(`${t('Nice to meet you')}, ${name.trim()}. ${t('Now I need three things from your phone: the camera, so I can see for you. Your location, for walking and for help. And notifications, for your medicine.')} ${t(BOX)} ${t('Touch the button when you are ready.')}`);
  };

  const allow = async () => {
    setBusy(true);
    const got: string[] = [];
    const missed: string[] = [];
    const steps: [string, string, () => Promise<{ granted: boolean }>][] = [
      [t('First, the camera.'), t('camera'), Camera.requestCameraPermissionsAsync],
      [t('Next, your location.'), t('location'), Location.requestForegroundPermissionsAsync],
      [t('Last, notifications.'), t('notifications'), () => Notifications.requestPermissionsAsync()],
    ];
    for (const [line, what, ask] of steps) {
      await speakAndWait(line);
      if (!alive.current) return;
      const ok = await ask().then((r) => r.granted, () => false);
      (ok ? got : missed).push(what);
    }
    setBusy(false);
    buzz('ok');
    setStep('people');
    tell(`${missed.length ? `${t('These are still off')}: ${missed.join(', ')}. ${t('You can say “is everything working” later and I will help you turn them on.')}` : t('All three are on.')} ${t('Last thing. Do you want to add someone I can call if you need help? Touch the button and say yes or no.')}`);
  };

  const finish = (people: boolean) => {
    usePet.getState().hatch();
    set({ onboarded: true, mode: 'sight', sight: { ...useSettings.getState().sight, speakAll: true } });
    // Arabic flips the layout to right-to-left, which needs a quick restart.
    if (applyDirection()) return;
    router.replace('/sight');
    if (people) setTimeout(() => router.push('/sight/people'), 50);
  };

  const listen = useListen((said) => {
    if (step === 'name') return gotName(nameIn(said));
    if (step === 'check') {
      if (saysYes(said)) return keepName();
      if (saysNo(said)) {
        setStep('name');
        return tell(t('Sorry. Touch the button and say your name again.'));
      }
      return gotName(nameIn(said));
    }
    if (step === 'people') {
      if (saysYes(said)) return finish(true);
      if (saysNo(said) || /skip|later/i.test(said)) return finish(false);
      tell(t('Please say yes or no.'));
    }
  });

  const press = async () => {
    if (busy) return;
    if (listen.listening) return listen.stop();
    if (step === 'allow') return allow();
    const perm = await ExpoSpeechRecognitionModule.getPermissionsAsync().catch(() => null);
    if (perm && !perm.granted && perm.canAskAgain) await speakAndWait(`${t('I need the microphone to hear you.')} ${t(BOX)}`);
    listen.start();
  };

  const label = listen.listening ? t('Listening… touch when done') : step === 'allow' ? t('I am ready') : step === 'name' ? t('Say my name') : t('Say yes or no');
  return (
    <Screen talk={false} footer={<Button icon={step === 'allow' ? 'check' : 'mic'} direct label={label} disabled={busy} onPress={press} />}>
      <Header eyebrow={t('Kin Sight')} title={t('Let’s set up together')} />
      <KinBig mood={listen.listening ? 'listening' : 'happy'} size={140} />
      <KinSays text={listen.partial || note} />
      {step === 'name' || step === 'check' ? (
        <>
          <Input label={t('Or type your name')} value={name} onChangeText={setName} autoCapitalize="words" maxLength={30} icon="user" />
          {name.trim() ? <Button v="secondary" icon="check" label={t('This is my name')} onPress={keepName} /> : null}
        </>
      ) : null}
      {step === 'people' ? <Button v="secondary" label={t('Skip for now')} onPress={() => finish(false)} /> : null}
      <Button v="ghost" icon="volume" label={t('Say that again')} direct onPress={() => tell(note)} />
    </Screen>
  );
}
