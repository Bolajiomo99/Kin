import { useCallback, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSettings } from '@/state/settings';
import { useListen } from '@/lib/listen';
import { useLaptop } from '@/lib/laptop';
import { laptopWish } from '@/lib/laptopWish';
import { brainRoute } from '@/brain/agent';
import { buzz, chatAnswer, greeting, quiet, routeWish, speak, useSight } from '@/lib/sight';
import { Gift, Moon, Pill, Row, Screen, SightAnswer, SosButton, TalkBar, Text, Tile, Tiles } from '@/ui/sight/kit';
import { hello } from '@/lib/everydayPure';
import { useEveryday } from '@/state/everyday';
import { useT } from '@/i18n';

// Kin Sight home: big tiles that speak, and one huge hold-to-talk button under the thumb.

let greeted = false;

export default function SightHome() {
  const t = useT();
  const name = useSettings((s) => s.userName);
  const volunteer = useSight((s) => s.status?.volunteer);
  const laptops = useLaptop((s) => s.laptops);
  const [answer, setAnswer] = useState('');
  const [thinking, setThinking] = useState(false);
  const busy = useRef(false);
  const days = useEveryday((s) => s.days.length);
  const [win, setWin] = useState<{ text: string; stars: number } | null>(null);
  /** Shutting the laptop down waits for a spoken yes. */
  const pendingYes = useRef<import('@/lib/laptop').Job | null>(null);

  useFocusEffect(
    useCallback(() => {
      useEveryday.getState().visit();
      const w = useEveryday.getState().takeWin();
      if (w) setWin(w);
      if (!greeted) {
        greeted = true;
        speak(w ? `${greeting(name)} ${w.text}` : greeting(name));
      } else if (w) speak(w.text);
      return () => quiet();
    }, [name]),
  );

  const go = (pathname: string, params?: Record<string, string>) => router.push({ pathname: pathname as never, params });

  const onSaid = async (said: string) => {
    if (!said.trim() || busy.current) return;
    busy.current = true;
    setAnswer('');
    try {
      if (pendingYes.current) {
        const job = pendingYes.current;
        pendingYes.current = null;
        if (/\b(yes|yeah|ok|okay|sure|do it|oui|ja|sí|si|bẹẹni|eh)\b/i.test(said)) {
          const r = await useLaptop.getState().job({ ...job, confirmed: true } as never);
          const line = r.note ?? 'Done. I told the laptop.';
          setAnswer(line);
          return speak(line);
        }
        setAnswer('Okay, I left the laptop alone.');
        return speak('Okay, I left the laptop alone.');
      }
      const r = routeWish(said);
      if (r && 'laptop' in r) {
        if (!laptops.length) {
          speak("You haven't linked a laptop yet. I'll open the laptop page so someone can help you link it.");
          go('/laptop');
          return;
        }
        setThinking(true);
        const out = await laptopWish(r.laptop, { confirmed: false });
        const needsYes = !out.ok ? out.needsYes : undefined;
        if (needsYes) pendingYes.current = needsYes;
        const line = needsYes ? `${out.say} Are you sure? Hold the button and say yes, or say no.` : out.say;
        setAnswer(line);
        speak(line);
        return;
      }
      if (r) return go(r.pathname, r.params);
      if (!brainRoute()) {
        const line = 'I need you to sign in or add a key before I can answer that. Ask someone to help you in Settings.';
        setAnswer(line);
        return speak(line);
      }
      setThinking(true);
      const text = await chatAnswer(said);
      setAnswer(text);
      speak(text);
    } catch {
      const line = "Sorry, I couldn't do that just now. Please try again.";
      setAnswer(line);
      speak(line);
    } finally {
      setThinking(false);
      busy.current = false;
    }
  };

  const listen = useListen((text) => onSaid(text));

  return (
    <Screen footer={<TalkBar listening={listen.listening} thinking={thinking} onStart={listen.start} onStop={listen.stop} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pill label={t('Day {n} together', { n: String(Math.max(1, days)) })} color="gold" />
        <Moon />
      </View>
      <Text v="display" accessibilityRole="header">
        {t(hello(name))}
      </Text>
      {listen.partial ? <Text color="muted">{listen.partial}</Text> : null}
      <SightAnswer text={answer} />
      {win ? <Gift title={win.text} sub={t('+{n} moon stars', { n: String(win.stars) })} icon="star" /> : null}
      <Tiles>
        <Tile id="read" icon="book" tint="sky" label={t('Read')} sub={t('Point the camera at text')} onPress={() => go('/sight/look', { mode: 'read' })} />
        <Tile id="money" icon="wallet" tint="mint" label={t('Money')} sub={t('Send, watch and save')} onPress={() => go('/sight/money-care')} />
        <Tile id="notes" icon="note" tint="gold" label={t('Notes')} sub={t('Which naira notes you are holding')} onPress={() => go('/sight/look', { mode: 'money' })} />
        <Tile id="around" icon="eye" tint="lav" label={t("What's around")} sub={t('Kin describes the room')} onPress={() => go('/sight/look', { mode: 'around' })} />
        <Tile id="more" icon="star" tint="peach" wide height={88} label={t('More')} sub={t('Jobs, games, walking, medicine and more')} onPress={() => go('/sight/more')} />
      </Tiles>
      <SosButton label={t('SOS · Get help')} onPress={() => go('/sight/sos', { kind: 'sos' })} />
      <Gift title={t('Today with Kin')} sub={t("A story, a riddle or a game · Say 'surprise me'")} onPress={() => go('/sight/today')} />
      {volunteer?.phone || volunteer?.link ? (
        <Row icon="phone" iconColor="mint" title={t('Talk to a volunteer')} sub={t('A real person who can see')} right="chev" onPress={() => Linking.openURL(volunteer.link ?? `tel:${volunteer.phone}`).catch(() => {})} />
      ) : null}
    </Screen>
  );
}
