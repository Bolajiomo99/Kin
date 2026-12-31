import { useEffect, useRef, useState } from 'react';
import { Pressable, Vibration, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSightColors } from '@/ui/sight/garden';
import { useSettings } from '@/state/settings';
import { buzz, leaving, ring, sendSafe, sendSos, sosLine, speak, speakAndWait, useSight } from '@/lib/sight';
import { Button, Screen } from '@/ui/sight/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/sight/kit';
import { urgentVoice } from '@/lib/naija';
import { useT } from '@/i18n';

// SOS: a short countdown you can stop with one tap anywhere, then Kin tells your people
// where you are. After a fall, Kin asks first if you're okay.

type Stage = 'counting' | 'sending' | 'sent' | 'cancelled' | 'nobody';

export default function Sos() {
  const t = useT();
  const c = useSightColors();
  const { kind = 'sos', auto } = useLocalSearchParams<{ kind?: 'sos' | 'fall'; auto?: string }>();
  const wait = useSettings((s) => (auto ? s.sight.sosCountdown : Math.min(5, s.sight.sosCountdown)));
  const caregivers = useSight((s) => s.caregivers);
  const [left, setLeft] = useState(wait);
  const [stage, setStage] = useState<Stage>(caregivers.length ? 'counting' : 'nobody');
  const [how, setHow] = useState('');
  const [sent, setSent] = useState(false);
  const alive = useRef(true);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    urgentVoice(true);
    return () => urgentVoice(false);
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  useEffect(() => {
    if (stage === 'nobody') {
      speak("You haven't added anyone for SOS yet. If you are in danger now, call 112. The button is in the middle of the screen, and it works with one touch. You can add someone you trust on the My people page.");
      return;
    }
    Vibration.vibrate([0, 400, 300, 400], true);
    speak(kind === 'fall' ? `It looks like you fell. Are you okay? Tap the screen if you are fine. Otherwise I'll tell your people in ${wait} seconds.` : `Sending SOS in ${wait} seconds. Tap the screen to stop.`);
    timer.current = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
      Vibration.cancel();
      leaving();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stage !== 'counting') return;
    if (left <= 0) {
      if (timer.current) clearInterval(timer.current);
      Vibration.cancel();
      setStage('sending');
      speak('Sending now.');
      sendSos(kind === 'fall' ? 'fall' : 'sos', caregivers)
        .catch(() => ({ how: 'none', count: 0 }) as const)
        .then(async (r) => {
          const line = sosLine(r);
          setHow(line);
          setSent(r.how !== 'none' && r.how !== 'draft');
          setStage('sent');
          buzz('warn');
          // With the messages app open on top, a call would hide the message still waiting to be sent.
          const call = caregivers[0];
          if (r.how === 'draft' || !call || useSettings.getState().sight.sosCall === false) return speak(line);
          await speakAndWait(`${line} Now I am calling ${call.name}.`);
          if (!alive.current) return;
          if (!(await ring(call.phone))) speak(`Press the call button to call ${call.name}.`);
        });
    } else if (left <= 3) {
      // Counting any earlier would talk over how to stop it.
      speak(String(left));
    }
  }, [left, stage, kind, caregivers]);

  const stop = () => {
    if (stage !== 'counting') return;
    if (timer.current) clearInterval(timer.current);
    Vibration.cancel();
    setStage('cancelled');
    speak(kind === 'fall' ? "Okay, I'm glad you're fine." : 'SOS stopped. Nothing was sent.');
    setTimeout(() => router.back(), 1500);
  };

  const safe = async () => {
    const r = await sendSafe(caregivers);
    if (r.how === 'draft') return speak('The message saying you are safe is ready. Press send, near the bottom right.');
    speak(r.how === 'none' ? "I couldn't tell them. Please call them so they don't worry." : "I've told your people you're safe now.");
    if (r.how !== 'none') router.back();
  };

  const first = caregivers[0];

  if (stage === 'counting') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={t("I'm okay, stop SOS")} onPress={stop} style={{ flex: 1, backgroundColor: c.danger, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 18 }}>
        <Icon name="sos" size={72} color="#FFFFFF" />
        <Text v="titleL" style={{ color: '#FFFFFF', textAlign: 'center' }}>
          {kind === 'fall' ? t('Are you okay?') : t('Sending SOS')}
        </Text>
        <Text style={{ color: '#FFFFFF', fontSize: 96, lineHeight: 110 }}>{Math.max(0, left)}</Text>
        <Text v="titleM" style={{ color: '#FFFFFF', textAlign: 'center' }}>
          {t('Tap anywhere to stop')}
        </Text>
      </Pressable>
    );
  }

  return (
    <Screen talk={false}>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 40 }}>
        <Icon name="sos" size={64} color={c.danger} />
        <Text v="titleL" center>
          {stage === 'sending' ? t('Telling your people…') : stage === 'cancelled' ? t('Stopped') : stage === 'nobody' ? t('No one to tell yet') : sent ? t('Your people know') : t('Not sent yet')}
        </Text>
        {how ? (
          <Text v="titleM" center>
            {how}
          </Text>
        ) : null}
      </View>
      <View style={{ gap: 12, marginTop: 32 }}>
        {first ? <Button icon="phone" label={t('Call {name}', { name: first.name })} direct onPress={() => ring(first.phone)} /> : null}
        <Button v="secondary" icon="phone" label={t('Call 112')} direct onPress={() => ring('112')} />
        {stage === 'sent' ? <Button v="secondary" icon="check" label={t("I'm safe now")} onPress={safe} /> : null}
        {stage === 'nobody' ? <Button v="secondary" icon="user" label={t('Add my people')} onPress={() => router.replace('/sight/people')} /> : null}
        <Button v="ghost" label={t('Back')} onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
