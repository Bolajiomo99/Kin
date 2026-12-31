import { useEffect, useRef, useState } from 'react';
import { Vibration } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { useListen } from '@/lib/listen';
import { bearing, buzz, compassWords, here, leaving, metres, sightApi, spokenDistance, TURN_BUZZ, turnWords, useTell } from '@/lib/sight';
import { usePlaces, type Place } from '@/state/places';
import { Button, Card, Header, KinSays, Label, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Where am I, which way is home, and places you save by standing there. The direction to a saved
// place works with no internet: it is a straight line, felt as buzzes, not a route.

const NO_PLACE = 'I need your location. Turn on location, and allow it for Kin.';

export async function addressAt(pt: { lat: number; lon: number }): Promise<string | null> {
  const r = await sightApi.place(pt.lat, pt.lon).catch(() => null);
  if (r?.address) return r.address;
  // The phone's own address finder, when Kin's server can't be reached.
  const a = (await Location.reverseGeocodeAsync({ latitude: pt.lat, longitude: pt.lon }).catch(() => []))[0];
  return a ? [a.name !== a.street ? a.name : null, a.street, a.district, a.city].filter(Boolean).join(', ') || null : null;
}

async function heading(): Promise<number | null> {
  const h = await Promise.race([Location.getHeadingAsync().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 3000))]);
  if (!h) return null;
  return h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
}

export default function Places() {
  const t = useT();
  const { said } = useLocalSearchParams<{ said?: string }>();
  const { places, save, remove, find } = usePlaces();
  const [note, tell] = useTell();
  const [naming, setNaming] = useState(false);

  const whereAmI = async () => {
    tell(t('One moment.'));
    const pt = await here();
    if (!pt) return tell(t(NO_PLACE));
    const [address, face] = await Promise.all([addressAt(pt), heading()]);
    const near = usePlaces.getState().places.map((p) => ({ p, m: metres(pt, p) })).sort((a, b) => a.m - b.m)[0];
    tell(
      [
        address ? `${t('You are near')} ${address}.` : t('I know the spot, but I could not find a street name for it.'),
        near && near.m < 50 ? `${t('This is')} ${near.p.name}.` : near ? `${near.p.name} ${t('is')} ${spokenDistance(near.m)} ${t('away')}.` : '',
        face != null ? `${t('You are facing')} ${compassWords(face)}.` : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
  };

  const point = async (p: Place) => {
    const [pt, face] = await Promise.all([here(), heading()]);
    if (!pt) return tell(t(NO_PLACE));
    const m = metres(pt, p);
    if (m < 15) {
      buzz('ok');
      return tell(`${t('You are at')} ${p.name}.`);
    }
    if (face == null) return tell(`${p.name} ${t('is')} ${spokenDistance(m)} ${t('away, to the')} ${compassWords(bearing(pt, p))}.`);
    const w = turnWords(face, bearing(pt, p));
    Vibration.vibrate([...TURN_BUZZ[w.side]]);
    tell(`${p.name} ${t('is')} ${spokenDistance(m)} ${t('away')}, ${w.words}. ${t('That is a straight line, so roads may bend.')}`);
  };

  const saveHere = async (name: string) => {
    setNaming(false);
    const clean = name.replace(/^(save|remember)?\s*(this place|here)?\s*(as|is|it's|call it)?\s*(my|the)?\s*/i, '').replace(/[.!]+$/, '').trim();
    if (!clean) {
      setNaming(true);
      return tell(t('What should I call this place? Tap the button and say a name, like home or my shop.'));
    }
    const pt = await here();
    if (!pt) return tell(t(NO_PLACE));
    save(clean, pt);
    buzz('ok');
    tell(`${t('Saved')} ${clean}. ${t('You can say: take me to')} ${clean}.`);
  };

  const hear = (words: string) => {
    if (naming || /^(save|remember)\b/i.test(words)) return void saveHere(words);
    if (/where am i|what street|which way|compass/i.test(words)) return void whereAmI();
    const hit = places.find((p) => words.toLowerCase().includes(p.name.toLowerCase())) ?? find(words);
    if (hit) return void point(hit);
    tell(t('Say where am I, save this place, or the name of a place you saved.'));
  };

  const ran = useRef(false);
  useEffect(() => {
    if (!ran.current) {
      ran.current = true;
      if (said && !/my places|saved places/i.test(said)) hear(said);
      else tell(places.length ? `${t('Your places')}: ${places.map((p) => p.name).join(', ')}.` : t('No places saved yet. Stand somewhere you want to find again, and tap Save this place.'));
    }
    return leaving;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const listen = useListen(hear);

  return (
    <Screen footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : naming ? t('Tap and say the name') : t('Tap and talk')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header eyebrow={t('Getting around')} title={t('My places')} />
      {note ? <KinSays text={note} /> : null}
      <Button icon="pin" label={t('Where am I?')} direct onPress={whereAmI} />
      <Button v="secondary" icon="star" label={t('Save this place')} onPress={() => saveHere('')} />
      {places.length ? <Label>{t('Saved places')}</Label> : null}
      {places.map((p) => (
        <Card key={p.id}>
          <Text v="titleS">{p.name}</Text>
          <Button v="secondary" icon="finger" label={`${t('Which way is')} ${p.name}?`} onPress={() => point(p)} />
          <Button v="secondary" icon="pin" label={`${t('Walk to')} ${p.name}`} onPress={() => router.push({ pathname: '/sight/walk', params: { to: p.name } })} />
          <Button v="ghost" icon="trash" label={`${t('Remove')} ${p.name}`} onPress={() => (remove(p.id), tell(`${t('Removed')} ${p.name}.`))} />
        </Card>
      ))}
      <Text v="bodyS" color="muted">{t('Feel it: two short buzzes is left, one long buzz is right, one short is straight ahead, three is behind you.')}</Text>
      <Text v="bodyS" color="muted">© OpenStreetMap contributors</Text>
    </Screen>
  );
}
