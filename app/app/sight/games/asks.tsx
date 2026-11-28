import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { buzz, speak, speakAndWait } from '@/lib/sight';
import { givesUp, isRight, pickRound, pointsFor, wantsHint, type Ask, type AskKind } from '@/lib/kinAsksPure';
import { useListen } from '@/lib/listen';
import { addStars, ownedTreats } from '@/lib/sightStars';
import { useEveryday } from '@/state/everyday';
import { Button, Dots, Header, Input, KinSays, Pill, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Kin Asks (designs G5–G7): five questions by voice. Say "hint" for a clue, "skip" to hear the answer.
// Kin is kind about how you say it: close spellings and accents count.

const RECENT_KEY = 'kin.sight.asks.recent';
const ROUND = 5;

export default function KinAsks() {
  const t = useT();
  const { kind = 'riddle' } = useLocalSearchParams<{ kind?: AskKind }>();
  const [round, setRound] = useState<Ask[]>([]);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [hinted, setHinted] = useState(false);
  const [note, setNote] = useState('');
  const [typed, setTyped] = useState('');
  const [done, setDone] = useState(false);
  const busy = useRef(false);
  const q = round[i];

  const begin = async () => {
    const recent: string[] = JSON.parse((await AsyncStorage.getItem(RECENT_KEY).catch(() => null)) ?? '[]');
    const r = pickRound(kind, recent, ROUND, Math.random, ownedTreats());
    setRound(r);
    setI(0);
    setScore(0);
    setDone(false);
    setHinted(false);
    AsyncStorage.setItem(RECENT_KEY, JSON.stringify([...r.map((x) => x.id), ...recent].slice(0, 20))).catch(() => {});
    const intro = kind === 'quiz' ? t('Nigeria quiz! Five questions.') : kind === 'proverb' ? t('Proverbs! I start, you finish.') : t('Riddles! Five of them.');
    setNote(`${intro} ${r[0]?.q ?? ''}`);
    speak(`${intro} ${t('Say hint for a clue, or skip.')} ${r[0]?.q ?? ''}`);
  };

  useEffect(() => {
    begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const next = async (gained: number) => {
    const total = score + gained;
    setScore(total);
    setHinted(false);
    if (i + 1 >= round.length) {
      setDone(true);
      const stars = Math.ceil(total / 2);
      if (stars) addStars(stars, `kin-asks-${kind}`);
      const win = useEveryday.getState().did('riddles', `We played Kin Asks and you got ${total} points.`);
      const line = `${t('That’s the end!')} ${total} ${t('points out of')} ${round.length * 2}. ${stars ? `${stars} ${t('moon stars for you.')}` : t('We will play again soon.')} ${win ? win.text : ''}`;
      setNote(line);
      await speakAndWait(line);
      return;
    }
    const nq = round[i + 1];
    setI(i + 1);
    setNote(nq.q);
    await speakAndWait(nq.q);
  };

  const hear = async (said: string) => {
    if (!q || busy.current || done) return;
    busy.current = true;
    try {
      if (wantsHint(said) && !hinted) {
        setHinted(true);
        setNote(`${t('Hint')}: ${t(q.hint)}`);
        await speakAndWait(`${t('Here is a clue')}: ${q.hint}`);
        return;
      }
      if (givesUp(said)) {
        buzz('tap');
        await speakAndWait(`${t('The answer is')} ${q.a[0]}. ${q.tell ?? ''}`);
        return next(0);
      }
      if (isRight(said, q)) {
        buzz('ok');
        await speakAndWait(`${['Yes!', 'Correct!', 'You got it!', 'Brilliant!'][i % 4]} ${q.tell ?? ''}`);
        return next(pointsFor(true, hinted));
      }
      buzz('warn');
      if (!hinted) {
        setHinted(true);
        setNote(`${t('Not quite. Clue')}: ${q.hint}`);
        await speakAndWait(`${t('Not quite. Here is a clue')}: ${q.hint}`);
        return;
      }
      await speakAndWait(`${t('Good try! It was')} ${q.a[0]}. ${q.tell ?? ''}`);
      return next(0);
    } finally {
      busy.current = false;
      setTyped('');
    }
  };

  const listen = useListen(hear);

  return (
    <Screen
      footer={
        done ? (
          <Button icon="play" label={t('Play again')} onPress={begin} />
        ) : (
          <Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Tap and answer')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />
        )
      }
    >
      <Header eyebrow={t('Kin Asks')} title={kind === 'quiz' ? t('Nigeria quiz') : kind === 'proverb' ? t('Proverbs') : t('Riddles')} right={<Pill label={`${score} ${t('pts')}`} color="gold" />} />
      <Dots cur={Math.min(i, ROUND - 1)} total={ROUND} />
      {note ? <KinSays text={note} mood={done ? 'happy' : listen.listening ? 'listening' : 'thinking'} /> : null}
      {!done && q ? (
        <View style={{ gap: 10 }}>
          <Button v="ghost" icon="volume" label={t('Say it again')} onPress={() => speak(q.q)} />
          <Input label={t('Or type your answer')} value={typed} onChangeText={setTyped} onSubmitEditing={() => hear(typed)} returnKeyType="done" />
          <Button v="secondary" label={t('Hint')} disabled={hinted} onPress={() => hear('hint')} />
          <Button v="ghost" label={t('Skip')} onPress={() => hear('skip')} />
        </View>
      ) : null}
    </Screen>
  );
}
