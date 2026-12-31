import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LightSensor } from 'expo-sensors';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { useSightColors } from '@/ui/sight/garden';
import { alpha } from '@/theme/tokens';
import { brainRoute } from '@/brain/agent';
import { canReadOffline, feelNote, feelNoteIn, seeOffline } from '@/lib/reader';
import { useEveryday } from '@/state/everyday';
import { useListen } from '@/lib/listen';
import { buzz, leaving, look, quiet, speak, whyNot, type LookMode } from '@/lib/sight';
import { Button, Chip, Header, Screen } from '@/ui/sight/kit';
import { Icon } from '@/ui/Icon';
import { SightAnswer } from '@/ui/sight/kit';
import { Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// The camera helper: read text, name naira notes, read medicine labels, describe the room,
// explain a form, or say colours. Tap anywhere on the picture to take it.

const MODES: { mode: LookMode; label: string; tip: string }[] = [
  { mode: 'read', label: 'Read', tip: 'Hold the paper flat, about one arm away, then tap the screen.' },
  { mode: 'money', label: 'Money', tip: 'Hold the notes flat in front of the phone, one or a few at a time, then tap the screen.' },
  { mode: 'medicine', label: 'Medicine', tip: 'Hold the pack close, about a hand away, and turn it so the label faces the phone. Tap the screen.' },
  { mode: 'around', label: 'Around me', tip: 'Hold the phone up in front of your chest, then tap the screen.' },
  { mode: 'people', label: 'People', tip: 'Hold the phone up in front of your chest and face the person, then tap the screen.' },
  { mode: 'form', label: 'Form', tip: 'Lay the form flat on a table and hold the phone above it. Tap the screen.' },
  { mode: 'color', label: 'Colours', tip: 'Hold the cloth in good light in front of the phone, then tap the screen.' },
];

export default function Look() {
  const t = useT();
  const c = useSightColors();
  const params = useLocalSearchParams<{ mode?: LookMode }>();
  const [mode, setMode] = useState<LookMode>(MODES.some((m) => m.mode === params.mode) ? (params.mode as LookMode) : 'read');
  // Siri or a spoken wish can ask for another kind of look while this page is already open.
  useEffect(() => {
    if (MODES.some((m) => m.mode === params.mode)) setMode(params.mode as LookMode);
  }, [params.mode]);
  const [perm, ask] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  const [torch, setTorch] = useState(false);
  const [answer, setAnswer] = useState('');
  const last = useRef<{ b64: string; uri: string } | null>(null);
  const tip = MODES.find((m) => m.mode === mode)!.tip;

  const byHand = useRef(false);
  const granted = !!perm?.granted;

  useEffect(() => {
    if (!perm || perm.granted) return;
    if (perm.canAskAgain) ask();
    else speak(t('I cannot see because the camera is not allowed. Open your phone settings, then Apps, then Kin, then Permissions, and allow the camera.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perm]);

  // Someone who can't see can't know the room is dark, so the torch comes on by itself.
  useEffect(() => {
    if (!granted) return;
    let sub: { remove: () => void } | null = null;
    LightSensor.isAvailableAsync()
      .then((ok) => {
        if (!ok) return;
        LightSensor.setUpdateInterval(700);
        sub = LightSensor.addListener(({ illuminance }) => {
          if (byHand.current || illuminance >= 8) return;
          byHand.current = true;
          setTorch(true);
        });
      })
      .catch(() => {});
    return () => sub?.remove();
  }, [granted]);

  useEffect(() => {
    if (!granted) return;
    speak(`${t(MODES.find((m) => m.mode === mode)!.label)}. ${t(tip)}`);
    return leaving;
  }, [mode, tip, granted, t]);

  const show = (line: string) => {
    setAnswer(line);
    speak(line);
  };

  const run = async (b64: string, uri: string, extra?: string) => {
    setBusy(true);
    speak(t('Looking.'));
    let why: unknown = { code: 'no_key' };
    try {
      if (await brainRoute()) {
        const text = await look(mode, b64, extra);
        buzz('ok');
        show(text);
        if (mode === 'money') {
          feelNoteIn(text);
          useEveryday.getState().did('notes');
        } else if (mode === 'read') useEveryday.getState().did('letters');
        return;
      }
    } catch (e) {
      why = e;
    }
    // No internet or no credits: the phone can still read print by itself.
    try {
      const seen = extra ? null : await seeOffline(mode, uri).catch(() => null);
      if (seen) {
        buzz(mode === 'money' && !seen.note ? 'warn' : 'ok');
        show(seen.text);
        if (seen.note) feelNote(seen.note);
        return;
      }
      buzz('warn');
      const print = ['read', 'money', 'medicine', 'form'].includes(mode);
      show(`${whyNot(why)}${print && !canReadOffline() ? ` ${t('The newest Kin app can read print without internet or credits. Ask someone to update Kin.')}` : ''}`);
    } finally {
      setBusy(false);
    }
  };

  const snap = async () => {
    if (busy || !cam.current) return;
    buzz();
    setBusy(true);
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.7, shutterSound: false });
      if (!pic?.uri) throw new Error('no_picture');
      // Small enough to send fast, sharp enough to read.
      const small = await manipulateAsync(pic.uri, [{ resize: pic.width >= pic.height ? { width: 1600 } : { height: 1600 } }], { compress: 0.7, format: SaveFormat.JPEG, base64: true });
      last.current = small.base64 ? { b64: small.base64, uri: pic.uri } : null;
      if (!last.current) throw new Error('no_picture');
      await run(last.current.b64, last.current.uri);
    } catch {
      buzz('warn');
      show(t("The camera didn't take the picture. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const follow = useListen((said) => {
    if (last.current && said.trim()) run(last.current.b64, last.current.uri, said);
  });

  if (!perm?.granted) {
    return (
      <Screen>
        <Header title={t('Camera')} />
        <Text v="titleM">{t('Kin needs the camera to see for you.')}</Text>
        <View style={{ height: 16 }} />
        <Button label={t('Allow camera')} icon="camera" onPress={() => (perm?.canAskAgain === false ? Linking.openSettings() : ask())} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Header title={t('Kin looks')} right={<Pressable accessibilityRole="switch" accessibilityState={{ checked: torch }} accessibilityLabel={t('Torch')} onPress={() => {
        byHand.current = true;
        setTorch(!torch);
        speak(torch ? t('Torch off.') : t('Torch on.'));
      }} style={{ padding: 8 }}><Icon name="bulb" size={26} color={torch ? c.gold : c.textSecondary} /></Pressable>} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {MODES.map((m) => (
          <Chip key={m.mode} label={t(m.label)} on={m.mode === mode} onPress={() => setMode(m.mode)} />
        ))}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Take the picture')} accessibilityHint={t(tip)} onPress={snap} style={{ height: 420, borderRadius: 24, overflow: 'hidden', borderWidth: 3, borderColor: busy ? c.gold : c.borderSubtle }}>
        <CameraView ref={cam} style={{ flex: 1 }} facing="back" enableTorch={torch} />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: alpha('#000000', 0.45), flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {busy ? <ActivityIndicator color={c.gold} /> : <Icon name="camera" size={26} color="#FFFFFF" />}
          <Text style={{ color: '#FFFFFF', flex: 1 }}>{busy ? t('Looking…') : t('Tap anywhere on the picture')}</Text>
        </View>
      </Pressable>
      <View style={{ height: 12 }} />
      <SightAnswer text={answer} />
      {mode === 'form' ? <Button v="secondary" icon="doc" label={t('Fill the form with me')} onPress={() => router.replace('/sight/form')} /> : null}
      {last.current ? (
        <View style={{ marginTop: 12 }}>
          <Button
            v="secondary"
            icon="mic"
            label={follow.listening ? t('Listening… tap when done') : t('Ask about this picture')}
            onPress={() => {
              quiet();
              follow.listening ? follow.stop() : follow.start();
            }}
          />
        </View>
      ) : null}
    </Screen>
  );
}
