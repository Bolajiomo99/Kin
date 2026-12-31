import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Camera } from 'expo-camera';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { hasSession } from '@/lib/api';
import { brainRoute } from '@/brain/agent';
import { canReadOffline } from '@/lib/reader';
import { wakeProblems } from '@/lib/wake';
import { KinOverlay } from '../../modules/kin-overlay';
import { leaving, sightApi, useSight, useTell, whyNot } from '@/lib/sight';
import { Button, Header, KinSays, Label, Row, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// "Is everything working?" Kin checks each thing it needs and says what is off and how to fix it.

type Line = { ok: boolean; name: string; fix: string; go?: () => void };

export default function Check() {
  const t = useT();
  const [lines, setLines] = useState<Line[]>([]);
  const [server, setServer] = useState<Line[]>([]);
  const [note, tell] = useTell();
  const settings = () => Linking.openSettings().catch(() => {});

  const run = useCallback(async () => {
    tell(t('Checking. One moment.'));
    const no = () => false;
    const [mic, hears, cam, loc, bell, brain, status] = await Promise.all([
      ExpoSpeechRecognitionModule.getPermissionsAsync().then((p) => p.granted, no),
      Promise.resolve().then(() => ExpoSpeechRecognitionModule.isRecognitionAvailable()).catch(no),
      Camera.getCameraPermissionsAsync().then((p) => p.granted, no),
      Location.getForegroundPermissionsAsync().then((p) => p.granted, no),
      Notifications.getPermissionsAsync().then((p) => p.granted, no),
      Promise.resolve().then(brainRoute).catch(() => null),
      sightApi.status().catch((e: unknown) => ({ error: e })),
    ]);
    const mine: Line[] = [
      { ok: mic, name: t('Microphone'), fix: t('Allow the microphone, so I can hear you.'), go: settings },
      { ok: hears, name: t('Understanding speech'), fix: t('Ask someone to install Speech Services by Google.') },
      { ok: cam, name: t('Camera'), fix: t('Allow the camera, so I can see for you.'), go: settings },
      { ok: loc, name: t('Location'), fix: t('Allow location, for walking, weather and SOS.'), go: settings },
      { ok: bell, name: t('Notifications'), fix: t('Allow notifications, so I can remind you about medicine.'), go: settings },
      ...(KinOverlay ? [{ ok: !wakeProblems().length, name: t('Hey Kin'), fix: wakeProblems()[0]?.fix ?? '', go: () => router.push('/voice/wake') }] : []),
      { ok: useSight.getState().caregivers.length > 0, name: t('People for SOS'), fix: t('Add at least one person I can call for help.'), go: () => router.push('/sight/people') },
      { ok: hasSession(), name: t('Signed in'), fix: t('Sign in, so Kin can text your people even when this phone cannot.'), go: () => router.push('/account/sign-in') },
      { ok: !!brain, name: t('Kin’s eyes and answers'), fix: canReadOffline() ? t('Add Kin credits. Until then I can only read print and naira notes.') : t('Add Kin credits. Without them I cannot describe pictures.'), go: () => router.push('/settings/credits') },
    ];
    const s = status as Partial<Awaited<ReturnType<typeof sightApi.status>>> & { error?: unknown };
    const theirs: Line[] = s.error
      ? [{ ok: false, name: t('Kin’s server'), fix: whyNot(s.error) }]
      : [
          { ok: true, name: t('Kin’s server'), fix: '' },
          { ok: !!s.sms, name: t('SOS texts from Kin'), fix: t('Not switched on yet. SOS uses this phone’s own texts.') },
          { ok: !!s.ussd || !!s.voiceLine, name: t('Kin on any phone'), fix: t('The phone line is not switched on yet.') },
          { ok: !!s.face, name: t('Face check'), fix: t('Not switched on yet.') },
          { ok: !!s.money, name: t('Sending money'), fix: t('Not switched on yet. Nothing can be sent.') },
        ];
    setLines(mine);
    setServer(theirs);
    const off = mine.filter((x) => !x.ok);
    const notYet = theirs.filter((x) => !x.ok);
    tell(
      `${off.length ? `${off.length === 1 ? t('One thing needs you') : `${off.length} ${t('things need you')}`}: ${off.map((x) => `${x.name}. ${x.fix}`).join(' ')}` : t('Everything on this phone is working.')}${notYet.length ? ` ${t('On Kin’s side')}: ${notYet.map((x) => `${x.name}. ${x.fix}`).join(' ')}` : ''}`,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    run();
    return leaving;
  }, [run]);

  const row = (l: Line) => <Row key={l.name} icon={l.ok ? 'check' : 'alert'} iconColor={l.ok ? 'mint' : 'coral'} title={l.name} sub={l.ok ? t('Working') : l.fix} onPress={l.ok ? undefined : l.go} />;
  return (
    <Screen>
      <Header eyebrow={t('Kin Sight')} title={t('Is everything working?')} />
      <KinSays text={note} />
      <Button v="secondary" icon="undo" label={t('Check again')} onPress={run} />
      {lines.length ? <Label>{t('On this phone')}</Label> : null}
      {lines.map(row)}
      {server.length ? <Label>{t('On Kin’s side')}</Label> : null}
      {server.map(row)}
    </Screen>
  );
}
