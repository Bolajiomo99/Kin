import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { LightSensor } from 'expo-sensors';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { buzz, speak } from '@/lib/sight';
import { useT } from '@/i18n';
import { Button, GIcon, Text, useGarden } from './kit';

export type Shot = { b64: string; uri: string };

/** A big camera you tap anywhere to use. It turns the torch on by itself when the room is dark. */
export function SnapView({ label, busy, onPicture, height = 380 }: { label: string; busy?: boolean; onPicture: (p: Shot) => void; height?: number }) {
  const t = useT();
  const g = useGarden();
  const [perm, ask] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [torch, setTorch] = useState(false);
  const [taking, setTaking] = useState(false);
  const granted = !!perm?.granted;

  useEffect(() => {
    if (!perm || perm.granted) return;
    if (perm.canAskAgain) ask();
    else speak(t('I cannot see because the camera is not allowed. Open your phone settings, then Apps, then Kin, then Permissions, and allow the camera.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perm]);

  useEffect(() => {
    if (!granted) return;
    let sub: { remove: () => void } | null = null;
    LightSensor.isAvailableAsync()
      .then((ok) => {
        if (ok) sub = LightSensor.addListener(({ illuminance }) => illuminance < 8 && setTorch(true));
      })
      .catch(() => {});
    return () => sub?.remove();
  }, [granted]);

  const snap = async () => {
    if (busy || taking || !cam.current) return;
    setTaking(true);
    buzz();
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.8, shutterSound: false });
      const small = await manipulateAsync(pic.uri, [{ resize: pic.width >= pic.height ? { width: 1800 } : { height: 1800 } }], { compress: 0.75, format: SaveFormat.JPEG, base64: true });
      if (!small.base64) throw new Error('no_picture');
      onPicture({ b64: small.base64, uri: pic.uri });
    } catch {
      buzz('warn');
      speak(t("The camera didn't take the picture. Try again."));
    } finally {
      setTaking(false);
    }
  };

  if (!granted) return <Button label={t('Allow camera')} icon="camera" onPress={() => (perm?.canAskAgain === false ? Linking.openSettings() : ask())} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={snap} style={{ height, borderRadius: 28, overflow: 'hidden', borderWidth: 3, borderColor: busy || taking ? g.gold : g.cardLine }}>
      <CameraView ref={cam} style={{ flex: 1 }} facing="back" enableTorch={torch} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: 'rgba(0,0,0,0.5)', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {busy || taking ? <ActivityIndicator color={g.gold} /> : <GIcon name="camera" size={26} color="#FFFFFF" />}
        <Text style={{ color: '#FFFFFF', flex: 1 }}>{busy ? t('Reading…') : label}</Text>
      </View>
    </Pressable>
  );
}
