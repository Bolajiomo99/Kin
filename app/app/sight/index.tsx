import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSettings } from '@/state/settings';
import { isTalking } from '@/lib/voice';
import { morningNews } from '@/lib/morning';
import { greeting, leaving, speak, useSight } from '@/lib/sight';
import { Gift, Moon, Pill, Row, Screen, SosButton, Text, Tile, Tiles } from '@/ui/sight/kit';
import { phoneLocked } from '@/lib/lock';
import { hello } from '@/lib/everydayPure';
import { useEveryday } from '@/state/everyday';
import { useT } from '@/i18n';
import { KinOverlay } from '../../modules/kin-overlay';

// Kin Sight home: big tiles that speak, and one huge hold-to-talk button under the thumb
// (every Kin Sight screen has that button; what it understands is in src/lib/sightTalk.ts).

let greeted = false;

export default function SightHome() {
  const t = useT();
  const name = useSettings((s) => s.userName);
  const days = useEveryday((s) => s.days.length);
  const wakeOff = useSettings((s) => !s.wake.enabled) && !!KinOverlay;
  const nobody = useSight((s) => !s.caregivers.length);
  const [win, setWin] = useState<{ text: string; stars: number } | null>(null);

  useFocusEffect(
    useCallback(() => {
      useEveryday.getState().visit();
      const w = useEveryday.getState().takeWin();
      if (w) setWin(w);
      if (!greeted) {
        greeted = true;
        const people = useSight.getState().caregivers.length ? '' : ` ${t('You have no one for S O S yet. Say: my people, to add someone you trust.')}`;
        const wake = KinOverlay && !useSettings.getState().wake.enabled ? ` ${t('Say: turn on Hey Kin, and you can call me even when the phone is locked.')}` : '';
        speak(`${greeting(name)}${people}${wake}${w ? ` ${w.text}` : ''}`);
      } else if (w) speak(w.text);
      return leaving;
    }, [name, t]),
  );

  // Once a day: new jobs that fit, and employers who wrote back. Said once Kin has finished the hello.
  const here = useRef(false);
  const [news, setNews] = useState('');
  useFocusEffect(
    useCallback(() => {
      here.current = true;
      return () => void (here.current = false);
    }, []),
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    morningNews()
      .then((line) => {
        if (gone || !line) return;
        setNews(line);
        const whenQuiet = () => {
          if (isTalking()) timer = setTimeout(whenQuiet, 1000);
          else if (here.current && !phoneLocked()) speak(line);
        };
        whenQuiet();
      })
      .catch(() => {});
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, []);

  const go = (pathname: string, params?: Record<string, string>) => router.push({ pathname: pathname as never, params });

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pill label={t('Day {n} together', { n: String(Math.max(1, days)) })} color="gold" />
        <Moon />
      </View>
      <Text v="display" accessibilityRole="header">
        {t(hello(name))}
      </Text>
      {win ? <Gift title={win.text} sub={t('+{n} moon stars', { n: String(win.stars) })} icon="star" /> : null}
      {news ? <Row icon="job" iconColor="gold" title={t('News about work')} sub={news} right="chev" onPress={() => go('/sight/jobs')} /> : null}
      <Tiles>
        <Tile id="read" icon="book" tint="sky" label={t('Read')} sub={t('Point the camera at text')} onPress={() => go('/sight/look', { mode: 'read' })} />
        <Tile id="money" icon="wallet" tint="mint" label={t('Money')} sub={t('Send, watch and save')} onPress={() => go('/sight/money-care')} />
        <Tile id="notes" icon="note" tint="gold" label={t('Notes')} sub={t('Which naira notes you are holding')} onPress={() => go('/sight/look', { mode: 'money' })} />
        <Tile id="around" icon="eye" tint="lav" label={t("What's around")} sub={t('Kin describes the room')} onPress={() => go('/sight/look', { mode: 'around' })} />
        <Tile id="pills" icon="pill" tint="pink" label={t('My medicine')} sub={t('Reminders, and did I take it?')} onPress={() => go('/sight/pills')} />
        <Tile id="walk" icon="pin" tint="mint" label={t('Walk')} sub={t('Step by step to a place')} onPress={() => go('/sight/walk')} />
        <Tile id="more" icon="star" tint="peach" wide height={88} label={t('More')} sub={t('Forms, business, learning, jobs, games and more')} onPress={() => go('/sight/more')} />
      </Tiles>
      <SosButton label={t('SOS · Get help')} onPress={() => go('/sight/sos', { kind: 'sos' })} />
      {nobody ? <Row icon="people" iconColor="coral" title={t('Add someone for SOS')} sub={t('Kin has no one to tell yet if you need help')} right="chev" onPress={() => go('/sight/people')} /> : null}
      {wakeOff ? <Row icon="mic" iconColor="gold" title={t('Turn on “Hey Kin”')} sub={t('Call me even when the phone is locked')} right="chev" onPress={() => go('/voice/wake', { said: 'turn on hey kin' })} /> : null}
      <Gift title={t('Today with Kin')} sub={t("A story, a riddle or a game · Say 'surprise me'")} onPress={() => go('/sight/today')} />
      <Row icon="phone" iconColor="mint" title={t('Talk to a volunteer')} sub={t('A real person who can see')} right="chev" onPress={() => go('/sight/volunteer')} />
    </Screen>
  );
}
