import { useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { LightSensor } from 'expo-sensors';
import { leaving, speak, useTell } from '@/lib/sight';
import { lightWords, lightGap } from '@/lib/sightPure';
import { Button, Header, Hero, KinSays, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Is the light on? Point the top of the phone around: the brighter it gets, the faster it buzzes.

export default function Light() {
  const t = useT();
  const [lux, setLux] = useState<number | null>(null);
  const [note, tell] = useTell();
  const now = useRef(0);

  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    let word = '';
    const beat = () => {
      if (gone) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      timer = setTimeout(beat, lightGap(now.current));
    };
    LightSensor.isAvailableAsync()
      .catch(() => false)
      .then((ok) => {
        if (gone) return;
        if (!ok) return tell(t('This phone cannot feel light by itself. Open What is around me instead, and I will use the camera.'));
        speak(t('Hold the phone up and turn slowly. It buzzes faster when it is brighter.'));
        LightSensor.setUpdateInterval(300);
        sub = LightSensor.addListener(({ illuminance }) => {
          now.current = illuminance;
          setLux(illuminance);
          const w = lightWords(illuminance);
          if (w !== word) {
            if (word) speak(t(w));
            word = w;
          }
        });
        timer = setTimeout(beat, 2500);
      });
    return () => {
      gone = true;
      clearTimeout(timer);
      sub?.remove();
      leaving();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Screen>
      <Header eyebrow={t('See and read')} title={t('Find the light')} />
      {lux != null ? <Hero big={t(lightWords(lux))} tint={lux > 50 ? 'gold' : 'lav'} /> : null}
      {note ? <KinSays text={note} /> : null}
      {lux != null ? <Button icon="volume" label={t('Is the light on?')} direct onPress={() => tell(t(lightWords(now.current)))} /> : null}
    </Screen>
  );
}
