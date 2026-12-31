import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Vibration } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { useKeepAwake } from 'expo-keep-awake';
import { ApiError } from '@/lib/api';
import { useListen } from '@/lib/listen';
import { here, leaving, metres, placeIn, saysYes, sightApi, speak, spokenDistance, turnSide, TURN_BUZZ, useTell, whyNot, type Walk } from '@/lib/sight';
import { useEveryday } from '@/state/everyday';
import { usePlaces } from '@/state/places';
import { Button, Card, Header, Input, KinSays, Row, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Walking help: Kin finds the place, says each turn a little before and when you reach it, and
// buzzes left or right. It helps, but never replaces your cane, guide dog or a person.

const CANE = 'Keep your cane or guide with you. I can be wrong about steps, holes and cars.';

export default function WalkScreen() {
  useKeepAwake();
  const t = useT();
  const params = useLocalSearchParams<{ to?: string }>();
  const [to, setTo] = useState(params.to ?? '');
  const [walk, setWalk] = useState<Walk | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, tell] = useTell();
  const watch = useRef<Location.LocationSubscription | null>(null);
  const alive = useRef(true);
  const places = usePlaces((s) => s.places);

  const stop = () => {
    watch.current?.remove();
    watch.current = null;
  };

  const start = async (place: string, again = false) => {
    if (!place.trim()) return;
    setBusy(true);
    stop();
    if (!again) tell(`${t('Finding')} ${place}.`);
    try {
      const pt = await here();
      if (!pt) return tell(t('I need your location. Turn on location, and allow it for Kin.'));
      const saved = usePlaces.getState().find(place);
      const w = await sightApi.walk(pt.lat, pt.lon, place, saved);
      if (!alive.current) return;
      if (saved) w.place.name = saved.name;
      setWalk(w);
      setStep(0);
      const first = w.steps[0]?.text ?? t('walk straight');
      tell(again ? `${t('New way.')} ${first}.` : `${w.place.name}${w.place.address ? `, ${w.place.address}` : ''}. ${t('About')} ${w.minutes} ${t('minutes walking')}, ${spokenDistance(w.distanceM)}. ${t(CANE)} ${t('First')}: ${first}.`);
      await follow(w, place);
    } catch (e) {
      const code = e instanceof ApiError ? e.message : '';
      tell(code === 'place_not_found' ? t("I couldn't find that place near you. Try another name, or add the street or area.") : code === 'no_route' ? t("I couldn't find a walking way there. It may be too far to walk.") : whyNot(e));
    } finally {
      setBusy(false);
    }
  };

  const follow = async (w: Walk, place: string) => {
    let i = 0;
    let warned = -1;
    let best = Infinity;
    const sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 4 }, (p) => {
      if ((p.coords.accuracy ?? 0) > 60) return; // too vague to give a turn on
      const me = { lat: p.coords.latitude, lon: p.coords.longitude };
      if (metres(me, w.place) < 18) {
        stop();
        Vibration.vibrate([0, 200, 100, 200, 100, 400]);
        useEveryday.getState().did('walks', `We walked to ${w.place.name}.`);
        return tell(`${t('You are at')} ${w.place.name}, ${t('or very close. Ask someone nearby to be sure of the door.')}`);
      }
      const cur = w.steps[i];
      if (!cur) return;
      const next = w.steps[i + 1];
      const d = metres(me, cur);
      best = Math.min(best, d);
      if (d < 12) {
        i += 1;
        best = Infinity;
        setStep(i);
        if (!next) return;
        Vibration.vibrate([...TURN_BUZZ[turnSide(next.maneuver)]]);
        return tell(`${t('Now')}: ${next.text}.`);
      }
      if (next && d < 35 && warned !== i) {
        warned = i;
        return speak(`${t('In')} ${spokenDistance(d)}: ${next.text}.`);
      }
      if (d > best + 60) {
        stop();
        tell(t('You have gone off the way. Stop somewhere safe while I find a new one.'));
        start(place, true);
      }
    });
    if (alive.current) watch.current = sub;
    else sub.remove();
  };

  useEffect(() => {
    alive.current = true;
    if (params.to) start(params.to);
    else tell(`${t('Where do you want to go? Tap the button at the bottom and say a place, like the nearest pharmacy.')}${places.length ? ` ${t('Your saved places are')} ${places.map((p) => p.name).join(', ')}.` : ''}`);
    return () => {
      alive.current = false;
      stop();
      leaving();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rideAsked = useRef(false);
  const ride = () => {
    const q = walk ? `&dropoff[latitude]=${walk.place.lat}&dropoff[longitude]=${walk.place.lon}&dropoff[nickname]=${encodeURIComponent(walk.place.name)}` : '';
    speak(t('Opening Uber. You choose and pay there, and nothing is booked until you do.'));
    Linking.openURL(`https://m.uber.com/ul/?action=setPickup&pickup=my_location${q}`).catch(() => tell(t('I could not open Uber on this phone.')));
  };

  const listen = useListen((said) => {
    if (rideAsked.current && saysYes(said)) return ride();
    rideAsked.current = false;
    if (/\b(ride|uber|bolt|taxi|cab)\b/i.test(said)) {
      rideAsked.current = true;
      return tell(t('Shall I open Uber? Say yes or no.'));
    }
    if (walk && /\b(next|repeat|again|what now)\b/i.test(said)) return tell(walk.steps[step]?.text ?? walk.place.name);
    if (/^stop\b/i.test(said)) {
      stop();
      setWalk(null);
      return tell(t('Okay, I stopped guiding you.'));
    }
    const p = placeIn(said) || said.replace(/[.?!]+$/, '');
    setTo(p);
    start(p);
  });

  return (
    <Screen footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Say where to go')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header title={t('Walk somewhere')} />
      {note ? <KinSays text={note} /> : null}
      {busy ? <ActivityIndicator /> : null}
      {walk ? (
        <>
          <Button icon="volume" label={t('Say this turn again')} direct onPress={() => tell(walk.steps[step]?.text ?? `${t('Head to')} ${walk.place.name}.`)} />
          <Text color="muted">{t('Step {n} of {all}', { n: Math.min(step + 1, walk.steps.length), all: walk.steps.length })}</Text>
          <Button v="secondary" icon="car" label={t('Get a ride there instead')} onPress={ride} />
          <Button v="ghost" icon="x" label={t('Stop guiding me')} onPress={() => (stop(), setWalk(null), tell(t('Okay, I stopped guiding you.')))} />
        </>
      ) : null}
      {!walk ? places.map((p) => <Row key={p.id} icon="star" iconColor="gold" title={`${t('Walk to')} ${p.name}`} onPress={() => (setTo(p.name), start(p.name))} />) : null}
      <Input label={t('Where to?')} value={to} onChangeText={setTo} icon="pin" returnKeyType="go" onSubmitEditing={() => start(to)} />
      <Button v="secondary" label={t('Go')} icon="pin" disabled={!to.trim() || busy} onPress={() => start(to)} />
      <Card>
        <Text color="peach">{t(CANE)}</Text>
      </Card>
      <Text v="bodyS" color="muted">{t('Two short buzzes is left. One long buzz is right.')}</Text>
      <Text v="bodyS" color="muted" accessibilityRole="link" onPress={() => Linking.openURL('https://www.openstreetmap.org/fixthemap').catch(() => {})}>
        {`${t('Maps')}: © OpenStreetMap contributors, Google. ${t('Report a map mistake')}`}
      </Text>
    </Screen>
  );
}
