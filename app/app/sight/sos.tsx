import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Vibration, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSightColors } from '@/ui/sight/garden';
import { api } from '@/lib/api';
import { useSettings } from '@/state/settings';
import { buzz, quiet, sendSos, speak, useSight } from '@/lib/sight';
import { Button, Screen } from '@/ui/sight/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/sight/kit';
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
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (stage === 'nobody') {
      speak("You haven't added anyone for SOS yet. Ask someone you trust to help you add them on the My people page. If you are in danger now, call 112.");
      return;
    }
    Vibration.vibrate([0, 400, 300, 400], true);
    speak(kind === 'fall' ? `It looks like you fell. Are you okay? Tap the screen if you are fine. Otherwise I'll tell your people in ${wait} seconds.` : `Sending SOS in ${wait} seconds. Tap the screen to stop.`);
    timer.current = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
      Vibration.cancel();
      quiet();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stage !== 'counting') return;
    if (left <= 0) {
      if (timer.current) clearInterval(timer.current);
      Vibration.cancel();
      setStage('sending');
      sendSos(kind === 'fall' ? 'fall' : 'sos', caregivers)
        .then((r) => {
          const line =
            r.how === 'server'
              ? `Done. I told ${r.count} of your people where you are. Stay where you are if you can.`
              : r.how === 'phone'
                ? 'I opened a message with your location to your people. Press send, or ask someone near you to press it.'
                : "I couldn't reach anyone. Please call 112.";
          setHow(line);
          setStage('sent');
          buzz('warn');
          speak(line);
        })
        .catch(() => {
          setHow("I couldn't send it. Please call 112.");
          setStage('sent');
          speak("I couldn't send it. Please call 112.");
        });
    } else if (left <= 5) {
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
    await api('/sight/safe', { method: 'POST' }).catch(() => {});
    speak("I've told your people you're safe now.");
    router.back();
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
    <Screen>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 40 }}>
        <Icon name="sos" size={64} color={c.danger} />
        <Text v="titleL" center>
          {stage === 'sending' ? t('Telling your people…') : stage === 'cancelled' ? t('Stopped') : stage === 'nobody' ? t('No one to tell yet') : t('Help is on the way')}
        </Text>
        {how ? (
          <Text v="titleM" center>
            {how}
          </Text>
        ) : null}
      </View>
      <View style={{ gap: 12, marginTop: 32 }}>
        {first ? <Button icon="phone" label={t('Call {name}', { name: first.name })} onPress={() => Linking.openURL(`tel:${first.phone}`)} /> : null}
        <Button v="secondary" icon="phone" label={t('Call 112')} onPress={() => Linking.openURL('tel:112')} />
        {stage === 'sent' ? <Button v="secondary" icon="check" label={t("I'm safe now")} onPress={safe} /> : null}
        {stage === 'nobody' ? <Button v="secondary" icon="user" label={t('Add my people')} onPress={() => router.replace('/sight/people')} /> : null}
        <Button v="ghost" label={t('Back')} onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
