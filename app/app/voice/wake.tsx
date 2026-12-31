import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import * as Notifications from 'expo-notifications';
import { KinOverlay } from '../../modules/kin-overlay';
import { leaving, useTell } from '@/lib/sight';
import { wakeProblems, type WakeProblem } from '@/lib/wake';
import { useSettings } from '@/state/settings';
import { Button, Header, KinSays, Label, Row, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// "Hey Kin" with the phone locked: turn it on, then fix whatever the phone still blocks, one step at a time.

const NAMES = { off: 'Hey Kin', locked: 'Works when locked', engine: 'Listening', voice: 'Voice check', open: 'Open over other apps', screen: 'Light up the locked screen', battery: 'Battery saving' } as const;

export default function Wake() {
  const t = useT();
  const { said = '' } = useLocalSearchParams<{ said?: string }>();
  const wake = useSettings((s) => s.wake);
  const [left, setLeft] = useState<WakeProblem[]>([]);
  const [note, tell] = useTell();
  const asked = useRef(false);

  const check = useCallback(() => {
    if (!KinOverlay) return tell(t('On this phone, call me with Siri, or open Kin and hold the button.'));
    const now = wakeProblems();
    setLeft(now);
    if (!now.length) return tell(t('Everything is ready. Lock your phone, wait a moment, then say “Hey Kin”. I will buzz when it is your turn to talk. After a restart, open Kin once so I can listen again.'));
    if (now[0].id === 'off') return tell(t('“Hey Kin” is off. Touch the button at the bottom to turn it on.'));
    tell(`${now.length === 1 ? t('One thing left') : `${now.length} ${t('things left')}`}. ${now[0].fix} ${t('Touch the button at the bottom and I will open the right page.')}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const turn = useCallback(
    async (on: boolean) => {
      if (on) {
        // Android only lets Kin listen, and show that it is listening, with these two allowed.
        const mic = await requestRecordingPermissionsAsync().then((p) => p.granted, () => false);
        if (!mic) return tell(t('I need the microphone to hear “Hey Kin”. Please allow it in your phone settings.'));
        await Notifications.requestPermissionsAsync().catch(() => null);
      }
      useSettings.getState().set({ wake: { ...useSettings.getState().wake, enabled: on, ...(on ? { screenOff: true } : {}) } });
      if (on) check();
      else tell(t('“Hey Kin” is off.'));
    },
    [check, t, tell],
  );

  useFocusEffect(
    useCallback(() => {
      const want = asked.current ? '' : said.toLowerCase();
      asked.current = true;
      if (/\b(turn|switch) off\b|\bstop\b/.test(want)) turn(false);
      else if (/\b(turn|switch) on\b|\bstart\b/.test(want) && KinOverlay) turn(true);
      else check();
      const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
      return () => {
        sub.remove();
        leaving();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const next = left[0];
  const fix = (p: WakeProblem) => (p.id === 'off' ? turn(true) : (p.go(), setTimeout(check, 1500)));
  return (
    <Screen footer={next ? <Button icon="check" direct label={next.id === 'off' ? t('Turn on “Hey Kin”') : `${t('Fix')}: ${t(NAMES[next.id])}`} onPress={() => fix(next)} /> : undefined}>
      <Header title={t('“Hey Kin”')} sub={t('Call me even when the phone is locked')} />
      <KinSays text={note} />
      {KinOverlay ? (
        <>
          <Row icon="mic" title={t('Answer to “Hey Kin”')} value={wake.enabled} onToggle={turn} />
          <Row icon="lock" title={t('Only answer voices I know')} sub={t('Teach Kin your voice')} right="chev" onPress={() => router.push('/voice/setup')} />
          {left.length > 1 ? <Label>{t('Still to do')}</Label> : null}
          {left.slice(1).map((p) => (
            <Row key={p.id} icon="alert" iconColor="coral" title={t(NAMES[p.id])} sub={p.fix} right="chev" onPress={() => fix(p)} />
          ))}
          <Button v="secondary" icon="undo" label={t('Check again')} onPress={check} />
          <KinSays text={t('While the phone is locked I can chat, tell the time, look through the camera, check the weather and send S O S. Money, messages and private things always wait for you to unlock.')} />
        </>
      ) : null}
    </Screen>
  );
}
