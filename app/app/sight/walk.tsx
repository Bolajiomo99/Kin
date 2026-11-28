import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { ApiError } from '@/lib/api';
import { useListen } from '@/lib/listen';
import { here, metres, sightApi, speak, type Walk } from '@/lib/sight';
import { Button, Card, Header, Input, Screen } from '@/ui/sight/kit';
import { SightAnswer } from '@/ui/sight/kit';
import { Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Walking help: Kin finds the place and says each turn as you reach it.
// It helps, but never replaces your cane, guide dog or a person.

const CANE = 'Keep your cane or guide with you. I can be wrong about steps, holes and cars.';

export default function WalkScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ to?: string }>();
  const [to, setTo] = useState(params.to?.replace(/^(take me to|walk to|go to|how do i get to)\s+/i, '') ?? '');
  const [walk, setWalk] = useState<Walk | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState('');
  const watch = useRef<Location.LocationSubscription | null>(null);

  const tell = (s: string) => {
    setLine(s);
    speak(s);
  };

  useEffect(() => {
    tell(params.to ? `Finding ${to}.` : 'Where do you want to go? Say a place, like the nearest pharmacy.');
    if (params.to && to) start(to);
    return () => watch.current?.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = async (place: string) => {
    if (!place.trim()) return;
    setBusy(true);
    try {
      const pt = await here();
      if (!pt) return tell('I need your location. Please turn on location for Kin.');
      const w = await sightApi.walk(pt.lat, pt.lon, place);
      setWalk(w);
      setStep(0);
      tell(`${w.place.name}. About ${w.minutes} minutes walking, ${Math.round(w.distanceM)} metres. ${CANE} First: ${w.steps[0]?.text ?? 'walk straight'}.`);
      watch.current?.remove();
      watch.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5 }, (p) => {
        const me = { lat: p.coords.latitude, lon: p.coords.longitude };
        setStep((i) => {
          const cur = w.steps[i];
          if (!cur) return i;
          if (metres(me, cur) < 15) {
            const next = w.steps[i + 1];
            tell(next ? `Now: ${next.text}.` : `You should be at ${w.place.name}. Ask someone nearby to be sure.`);
            return i + 1;
          }
          return i;
        });
        if (metres(me, w.place) < 20) {
          watch.current?.remove();
          tell(`You're about at ${w.place.name}.`);
        }
      });
    } catch (e) {
      const code = e instanceof ApiError ? e.message : '';
      tell(code === 'place_not_found' ? "I couldn't find that place. Try another name." : code === 'maps_not_ready' ? 'Walking help is not switched on yet.' : code === 'no_route' ? "I couldn't find a walking way there." : "I couldn't get directions. Check the internet.");
    } finally {
      setBusy(false);
    }
  };

  const whereAmI = async () => {
    const pt = await here();
    if (!pt) return tell('I need your location. Please turn on location for Kin.');
    const r = await sightApi.place(pt.lat, pt.lon).catch(() => null);
    tell(r?.address ? `You are near ${r.address}.` : "I couldn't tell the address here.");
  };

  const listen = useListen((said) => {
    const p = said.replace(/^(take me to|walk to|go to|how do i get to)\s+/i, '');
    setTo(p);
    start(p);
  });

  return (
    <Screen footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Say where to go')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header title={t('Walk somewhere')} />
      <Card>
        <Text color="warning">{t(CANE)}</Text>
      </Card>
      <View style={{ gap: 12, marginTop: 12 }}>
        <Input label={t('Where to?')} value={to} onChangeText={setTo} icon="pin" returnKeyType="go" onSubmitEditing={() => start(to)} />
        <Button label={t('Go')} icon="pin" disabled={!to.trim() || busy} onPress={() => start(to)} />
        {busy ? <ActivityIndicator /> : null}
        <SightAnswer text={line} />
        {walk ? (
          <>
            <Button v="secondary" icon="volume" label={t('Say the next turn again')} onPress={() => tell(walk.steps[step]?.text ?? `Head to ${walk.place.name}.`)} />
            <Text color="textSecondary">{t('Step {n} of {all}', { n: Math.min(step + 1, walk.steps.length), all: walk.steps.length })}</Text>
          </>
        ) : null}
        <Button v="secondary" icon="pin" label={t('Where am I?')} onPress={whereAmI} />
      </View>
    </Screen>
  );
}
