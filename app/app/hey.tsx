import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useFonts } from 'expo-font';
import { useKeepAwake } from 'expo-keep-awake';
import { Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Manrope_600SemiBold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { KinOverlay } from '../modules/kin-overlay';
import { useT } from '@/i18n';
import { useListen } from '@/lib/listen';
import { phoneLocked, unlockPhone } from '@/lib/lock';
import { withoutName } from '@/lib/lockPure';
import { resumeWake } from '@/lib/overlay';
import { screenReaderOn } from '@/lib/screenReader';
import { buzz, quickWish, quiet, routeWish, saysNo, saysYes, useTell } from '@/lib/sight';
import { answerWish } from '@/lib/sightTalk';
import { isTalking, say } from '@/lib/voice';
import { useChat } from '@/state/chat';
import { useSettings } from '@/state/settings';
import { Button, KinBig, KinSays, Screen, SosButton, Text } from '@/ui/sight/kit';

// "Hey Kin": the one screen that may talk over the lock screen, in Kin and in Kin Sight. It listens,
// answers out loud, then listens again until there is nothing more to say. It shows only this talk,
// never older chats. Private things ask for the phone's own unlock first.

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const openQuestion = () => (useChat.getState().busy ? [...useChat.getState().items].reverse().find((x) => x.kind === 'approval' && x.answer === null) : undefined);

export default function Hey() {
  const t = useT();
  useKeepAwake();
  useFonts({ Fredoka_600SemiBold, Fredoka_700Bold, Manrope_600SemiBold, Manrope_800ExtraBold });
  const { at } = useLocalSearchParams<{ at?: string }>();
  const sight = useSettings((s) => s.mode === 'sight');
  const [heard, setHeard] = useState('');
  const [answer, tell] = useTell();
  const [shown, setShown] = useState('');
  const [thinking, setThinking] = useState(false);
  const here = useRef(false);
  /** Goes up with every new thing said, so an older answer never starts the mic again. */
  const turn = useRef(0);
  const talked = useRef(false);

  /** Waits for Kin to finish, so it never hears itself. */
  const untilQuiet = async (line: string) => {
    await pause(350);
    while (isTalking()) await pause(200);
    // TalkBack reads the short lines, and it doesn't say when it is done.
    if (screenReaderOn()) await pause(600 + line.length * 85);
  };

  const finish = () => {
    setThinking(false);
    resumeWake();
    if (phoneLocked()) KinOverlay?.leaveLockScreen?.();
  };

  /** Everyday Kin: SOS and stopping work here too, and the rest goes to chat. */
  const everyday = async (said: string): Promise<string> => {
    const place = routeWish(said);
    if (place && 'pathname' in place && place.pathname === '/sight/sos') {
      router.push({ pathname: '/sight/sos', params: place.params });
      return '';
    }
    const q = openQuestion();
    if (q) {
      if (saysNo(said)) useChat.getState().answer(q.id, false);
      else if (saysYes(said)) useChat.getState().answer(q.id, true);
      else tell(t('Please say yes or no.'));
      return '';
    }
    if (quickWish(said) === 'stop') {
      useChat.getState().stop();
      quiet();
      return '';
    }
    const reply = await useChat.getState().send(said, 'voice');
    if (reply !== null) return reply;
    const last = useChat.getState().items.at(-1);
    if (last?.kind !== 'error') return '';
    const line = t('Something went wrong, so I could not answer. Please try again.');
    say(line);
    return line;
  };

  const onSaid = async (raw: string) => {
    const said = withoutName(raw);
    if (!said) return void pause(500).then(() => void (here.current && listen.start()));
    const mine = ++turn.current;
    talked.current = true;
    const stopping = quickWish(said) === 'stop' || /^(thank you|thanks|bye|goodbye|that('s| is) all)\b/i.test(said);
    setHeard(said);
    setShown('');
    if (stopping && !openQuestion()) {
      useChat.getState().stop();
      quiet();
      return finish();
    }
    setThinking(true);
    let line = '';
    let done = false;
    const job = (sight ? answerWish(said, '/hey', (x) => ((line = x), setShown(x))) : everyday(said).then((x) => ((line = x), setShown(x)))).catch(() => {
      line = t('Something went wrong, so I could not answer. Please try again.');
      setShown(line);
      say(line);
    });
    job.finally(() => (done = true));
    // Kin may stop halfway to ask yes or no. Listen for that answer; it arrives here as a new turn.
    let asked = '';
    while (!done) {
      await pause(250);
      const q = openQuestion();
      if (!q || q.id === asked) continue;
      asked = q.id;
      await untilQuiet('text' in q ? q.text : '');
      if (here.current && openQuestion()?.id === q.id) listen.start();
    }
    await job;
    if (mine !== turn.current) {
      // This was the job a yes or no belonged to: its answer is the one to follow.
      if (!asked) return;
      turn.current += 1;
    } else if (openQuestion()) {
      // It was neither yes nor no.
      await untilQuiet(line);
      if (here.current && openQuestion() && mine === turn.current) listen.start();
      return;
    } else if (useChat.getState().busy) return;
    const now = turn.current;
    setThinking(false);
    if (!here.current) return;
    await untilQuiet(line);
    if (!here.current || now !== turn.current) return;
    listen.start();
  };

  const listen = useListen(onSaid, (code) => {
    // Silence after an answer means the talk is over. Silence at the start deserves a word.
    if (code !== 'no-speech' && code !== 'speech-timeout') return false;
    if (openQuestion()) return false;
    if (talked.current) finish();
    else {
      tell(KinOverlay ? t('I did not hear anything. Say “Hey Kin” when you need me.') : t('I did not hear anything. Touch the button at the bottom when you need me.'));
      untilQuiet('').then(() => here.current && finish());
    }
    return true;
  });

  useFocusEffect(
    useCallback(() => {
      here.current = true;
      return () => void (here.current = false);
    }, []),
  );

  // Every "Hey Kin" is a new visit.
  useEffect(() => {
    KinOverlay?.clearWakeNotice?.();
    turn.current += 1;
    talked.current = false;
    setHeard('');
    setShown('');
    quiet();
    listen.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  // The moment to speak, for someone who can't see the screen change.
  useEffect(() => {
    if (listen.listening) buzz('ok');
  }, [listen.listening]);

  const words = listen.partial || heard;
  return (
    <Screen talk={false} footer={<Button icon="mic" direct label={listen.listening ? t('Listening… touch when done') : t('Talk to Kin')} onPress={() => (listen.listening ? listen.stop() : (quiet(), listen.start()))} />}>
      <KinBig mood={listen.listening ? 'listening' : thinking ? 'thinking' : 'happy'} size={170} />
      <Text v="titleL" center accessibilityRole="header">
        {listen.listening ? t('I’m listening') : thinking ? t('Thinking…') : t('Hey, it’s Kin')}
      </Text>
      {words ? (
        <Text v="titleM" center>
          “{words}”
        </Text>
      ) : null}
      {shown || answer ? <KinSays text={shown || answer} /> : null}
      <SosButton label={t('SOS · Get help')} onPress={() => router.push({ pathname: '/sight/sos', params: { kind: 'sos' } })} />
      <Button
        v="secondary"
        label={t('Open Kin')}
        onPress={async () => {
          if (await unlockPhone()) router.replace(sight ? '/sight' : '/(tabs)/chat');
        }}
      />
    </Screen>
  );
}
