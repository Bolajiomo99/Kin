import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { useSightColors } from '@/ui/sight/garden';
import { alpha } from '@/theme/tokens';
import { brainRoute } from '@/brain/agent';
import { useListen } from '@/lib/listen';
import { buzz, look, quiet, speak, type LookMode } from '@/lib/sight';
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
  { mode: 'form', label: 'Form', tip: 'Lay the form flat on a table and hold the phone above it. Tap the screen.' },
  { mode: 'color', label: 'Colours', tip: 'Hold the cloth in good light in front of the phone, then tap the screen.' },
];

export default function Look() {
  const t = useT();
  const c = useSightColors();
  const params = useLocalSearchParams<{ mode?: LookMode }>();
  const [mode, setMode] = useState<LookMode>(MODES.some((m) => m.mode === params.mode) ? (params.mode as LookMode) : 'read');
  const [perm, ask] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  const [torch, setTorch] = useState(false);
  const [answer, setAnswer] = useState('');
  const last = useRef<string | null>(null);
  const tip = MODES.find((m) => m.mode === mode)!.tip;

  useEffect(() => {
    if (perm && !perm.granted && perm.canAskAgain) ask();
  }, [perm, ask]);

  useEffect(() => {
    speak(`${MODES.find((m) => m.mode === mode)!.label}. ${tip}`);
    return () => quiet();
  }, [mode, tip]);

  const run = async (b64: string, extra?: string) => {
    if (!brainRoute()) {
      const line = 'Please sign in or add a key in Settings first, so I can see for you.';
      setAnswer(line);
      return speak(line);
    }
    setBusy(true);
    speak('Looking.');
    try {
      const text = await look(mode, b64, extra);
      setAnswer(text);
      buzz('ok');
      speak(text);
    } catch {
      const line = "Sorry, I couldn't look at that. Check the internet and try again.";
      setAnswer(line);
      speak(line);
    } finally {
      setBusy(false);
    }
  };

  const snap = async () => {
    if (busy || !cam.current) return;
    buzz();
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.7, shutterSound: false });
      if (!pic?.uri) throw new Error('no_picture');
      // Small enough to send fast, sharp enough to read.
      const small = await manipulateAsync(pic.uri, [{ resize: pic.width >= pic.height ? { width: 1600 } : { height: 1600 } }], { compress: 0.7, format: SaveFormat.JPEG, base64: true });
      last.current = small.base64 ?? null;
      if (last.current) await run(last.current);
    } catch {
      speak("The camera didn't take the picture. Try again.");
    }
  };

  const follow = useListen((said) => {
    if (last.current && said.trim()) run(last.current, said);
  });

  if (!perm?.granted) {
    return (
      <Screen>
        <Header title={t('Camera')} />
        <Text v="titleM">{t('Kin needs the camera to see for you.')}</Text>
        <View style={{ height: 16 }} />
        <Button label={t('Allow camera')} icon="camera" onPress={() => ask()} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <Header title={t('Kin looks')} right={<Pressable accessibilityRole="switch" accessibilityState={{ checked: torch }} accessibilityLabel={t('Torch')} onPress={() => setTorch(!torch)} style={{ padding: 8 }}><Icon name="bulb" size={26} color={torch ? c.gold : c.textSecondary} /></Pressable>} />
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
