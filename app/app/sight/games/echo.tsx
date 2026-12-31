import { useEffect, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import { buzz, speakAndWait, speak, leaving } from '@/lib/sight';
import { answer, dirWords, newGame, nextDir, pitchOf, play, starsFor, swipeDir, windowMs, type Dir, type Echo } from '@/lib/echoTrailPure';
import { playTone, stopTones } from '@/lib/tones';
import { addStars } from '@/lib/sightStars';
import { useEveryday } from '@/state/everyday';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button, Header, KinSays, Pad, Pill, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Echo Trail (design G2–G4): Kin plays a sound on your left, right or ahead. Swipe toward it
// (or tap the big pads) before it fades. Three lives; it speeds up every five right answers.

const BEST_KEY = 'kin.sight.echo.best';

export default function EchoTrail() {
  const t = useT();
  const [g, setG] = useState<Echo>(newGame());
  const [playing, setPlaying] = useState(false);
  const [note, setNote] = useState('');
  const gRef = useRef(g);
  gRef.current = g;
  const hist = useRef<Dir[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    AsyncStorage.getItem(BEST_KEY)
      .then((v) => v && setG((x) => ({ ...x, best: Number(v) || 0 })))
      .catch(() => {});
    speak(t('Echo Trail. I will play a sound on your left, your right, or straight ahead. Swipe toward it, or tap the pad on that side. Headphones make it easier. Tap Start when ready.'));
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
      stopTones();
      leaving();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const round = (game: Echo) => {
    if (!alive.current || game.over) return;
    const d = nextDir(hist.current);
    hist.current = [...hist.current, d].slice(-6);
    const next = play(game, d, Date.now());
    setG(next);
    gRef.current = next;
    playTone(d, pitchOf(next.level, d)).catch(() => {});
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => respond(null), windowMs(next.level) + 50);
  };

  const finish = async (game: Echo) => {
    setPlaying(false);
    const stars = starsFor(game.score);
    if (stars) addStars(stars, 'echo-trail');
    const win = useEveryday.getState().did('games', `We played Echo Trail and you scored ${game.score}.`);
    AsyncStorage.setItem(BEST_KEY, String(game.best)).catch(() => {});
    const line = `${t('Game over! You scored')} ${game.score}${game.score >= game.best && game.score > 0 ? `, ${t('your best ever!')}` : '.'} ${stars ? `${t('You won')} ${stars} ${t('moon stars.')}` : ''} ${win ? win.text : ''}`;
    setNote(line);
    await speakAndWait(line);
  };

  const respond = async (dir: Dir | null) => {
    if (timer.current) clearTimeout(timer.current);
    const r = answer(gRef.current, dir, Date.now());
    if (r.result === 'none') return;
    setG(r.game);
    gRef.current = r.game;
    if (r.result === 'hit') {
      buzz('ok');
      if (r.levelUp) {
        setNote(`${t('Level')} ${r.game.level}!`);
        await speakAndWait(`${t('Level')} ${r.game.level}! ${t('Faster now.')}`);
      }
    } else {
      buzz('warn');
      const was = gRef.current;
      const missed = hist.current[hist.current.length - 1];
      const line = r.result === 'late' ? t('Too slow!') : `${t('It was')} ${t(dirWords[missed])}.`;
      setNote(line);
      if (r.game.over) return finish(was);
      await speakAndWait(`${line} ${r.game.lives} ${r.game.lives === 1 ? t('life left') : t('lives left')}.`);
    }
    setTimeout(() => round(gRef.current), 450);
  };

  const start = async () => {
    const fresh = newGame(gRef.current.best);
    hist.current = [];
    setG(fresh);
    gRef.current = fresh;
    setPlaying(true);
    setNote('');
    await speakAndWait(t('Here we go!'));
    round(fresh);
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, s) => Math.abs(s.dx) > 20 || Math.abs(s.dy) > 20,
      onPanResponderRelease: (_e, s) => {
        const d = swipeDir(s.dx, s.dy);
        if (d && gRef.current.want) respond(d);
      },
    }),
  ).current;

  return (
    <Screen talk={false} scroll={false} footer={!playing ? <Button icon="play" label={g.score || g.over ? t('Play again') : t('Start')} onPress={start} /> : undefined}>
      <Header eyebrow={t('Games')} title={t('Echo Trail')} right={<Pill label={`${'♥'.repeat(Math.max(0, g.lives))}`} color="pink" />} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
        <Text v="label" accessibilityLiveRegion="polite">{`${t('Score')} ${g.score}`}</Text>
        <Text v="label">{`${t('Level')} ${g.level}`}</Text>
        <Text v="label">{`${t('Best')} ${g.best}`}</Text>
      </View>
      {note ? <KinSays text={note} mood={g.over ? 'happy' : 'listening'} /> : null}
      <View {...pan.panHandlers} style={{ flex: 1, gap: 10 }} accessible accessibilityLabel={t('Game area. Swipe left, right or up toward the sound.')}>
        <Pad label={t('Ahead')} sub={t('Swipe up')} icon="up" tint="mint" height={120} onPress={() => respond('ahead')} />
        <View style={{ flexDirection: 'row', gap: 10, flex: 1 }}>
          <View style={{ flex: 1 }}>
            <Pad label={t('Left')} sub={t('Swipe left')} icon="left" tint="sky" height={220} onPress={() => respond('left')} />
          </View>
          <View style={{ flex: 1 }}>
            <Pad label={t('Right')} sub={t('Swipe right')} icon="right" tint="peach" height={220} onPress={() => respond('right')} />
          </View>
        </View>
      </View>
    </Screen>
  );
}
