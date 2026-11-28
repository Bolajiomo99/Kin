import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { flap, newFlight, points, step, RULES, type Flight } from '@/games/flight';
import { useFinishGame, type GameResult } from '@/games/finish';
import { GardenScene } from '@/pet/art';
import { skyAt } from '@/pet/garden';
import { GameOver } from '@/pet/GameOver';
import { useGarden } from '@/state/garden';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha, shadow } from '@/theme/tokens';
import { Bubble, Button, Card, Pill, Screen } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const kinFlying = require('../../assets/pet/flying.webp');

/** A soft cloud tower. `fromTop` says which way the rounded end faces. */
function Tower({ x, top, height, fromTop }: { x: number; top: number; height: number; fromTop: boolean }) {
  const w = RULES.pillarW;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top, width: w, height }}>
      <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 26, borderTopLeftRadius: fromTop ? 0 : 36, borderTopRightRadius: fromTop ? 0 : 36, borderBottomLeftRadius: fromTop ? 36 : 0, borderBottomRightRadius: fromTop ? 36 : 0 }} />
      <View style={{ position: 'absolute', [fromTop ? 'bottom' : 'top']: -10, left: -10, width: w + 20, height: 30, borderRadius: 15, backgroundColor: '#FFFFFF' }} />
      <View style={{ position: 'absolute', [fromTop ? 'bottom' : 'top']: -16, left: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFFFFF' }} />
    </View>
  );
}

export default function MoonFlight() {
  const t = useT();
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const kinName = useSettings((s) => s.kinName);
  const best = useGarden((s) => s.best.flight ?? 0);
  const finish = useFinishGame();
  const [mode, setMode] = useState<'ready' | 'on' | 'paused' | 'over'>('ready');
  const [game, setGame] = useState<Flight>(() => newFlight(W, H));
  const [result, setResult] = useState<GameResult | null>(null);
  const ref = useRef(game);
  ref.current = game;
  const sky = skyAt(new Date().getHours());

  // The game loop: one step per screen frame while playing.
  useEffect(() => {
    if (mode !== 'on') return;
    let raf = 0;
    let last = 0;
    const loop = (ts: number) => {
      const dt = last ? (ts - last) / 1000 : 0;
      last = ts;
      const before = ref.current;
      const next = step(before, dt);
      if (next.stars > before.stars || next.score > before.score) Haptics.selectionAsync().catch(() => {});
      if (next.shield !== before.shield && !next.shield) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      setGame(next);
      if (next.over) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        setResult(finish('flight', points(next)));
        setMode('over');
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mode, finish]);

  const start = useCallback(() => {
    setGame(newFlight(W, H));
    setResult(null);
    setMode('on');
  }, [W, H]);

  const tap = () => {
    if (mode !== 'on') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setGame((g) => flap(g));
  };

  if (mode === 'ready')
    return (
      <Screen bg={<GardenScene sky={sky} />}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={() => router.back()} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="back" size={20} />
          </Pressable>
          <Pill icon="trophy" label={t('Best: {best}', { best })} />
        </View>
        <View style={{ alignItems: 'center', gap: 12, paddingTop: 24 }}>
          <Text v="display" center style={{ color: sky === 'day' ? '#2B2148' : '#FFF6E6' }}>
            {t('Moon Flight')}
          </Text>
          <Bubble text={t('Tap to flap! Help me fly between the clouds and grab the stars.')} maxWidth={W - 60} />
          <Image source={kinFlying} style={{ width: 200, height: 200 }} contentFit="contain" />
        </View>
        <Card style={{ gap: 10 }}>
          {[
            ['play', t('Tap anywhere to flap up')],
            ['star', t('Stars give extra points')],
            ['moon', t('A moon bubble saves you from one bump')],
          ].map(([ic, s]) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Icon name={ic as 'play'} size={18} color="gold" />
              <Text v="body">{s}</Text>
            </View>
          ))}
        </Card>
        <Button label={t('Fly!')} icon="play" onPress={start} />
        <Text v="tiny" color="soft" center>
          {t('Every flight gives moon stars. Playing makes {kin} happy, and a little tired.', { kin: kinName })}
        </Text>
      </Screen>
    );

  if (mode === 'over')
    return (
      <Screen bg={<GardenScene sky={sky} dim />}>
        <GameOver score={t('{n} points', { n: points(game) })} best={String(result?.best ?? best)} stars={result?.stars} newBest={result?.newBest} again={start} />
      </Screen>
    );

  const tilt = Math.max(-25, Math.min(40, game.vy / 18));
  return (
    <Pressable accessibilityLabel={t('Tap to flap')} onPressIn={tap} style={{ flex: 1, backgroundColor: c.bg }}>
      <GardenScene sky={sky} />
      {game.pillars.map((p) => (
        <View key={p.id}>
          <Tower x={p.x} top={0} height={p.gapY - p.gap / 2} fromTop />
          <Tower x={p.x} top={p.gapY + p.gap / 2} height={H - (p.gapY + p.gap / 2)} fromTop={false} />
        </View>
      ))}
      {game.pickups.map((p) =>
        p.taken ? null : (
          <View key={p.id} pointerEvents="none" style={{ position: 'absolute', left: p.x - 16, top: p.y - 16, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: p.kind === 'shield' ? alpha(c.sky, 0.35) : 'transparent' }}>
            <Icon name={p.kind === 'shield' ? 'moon' : 'star'} size={26} color={p.kind === 'shield' ? '#7FD0FF' : '#FFC15E'} strokeWidth={2.6} />
          </View>
        ),
      )}
      <View pointerEvents="none" style={{ position: 'absolute', left: game.kinX - 36, top: game.y - 36, width: 72, height: 72, transform: [{ rotate: `${tilt}deg` }] }}>
        {game.shield ? <View style={{ position: 'absolute', left: -6, top: -6, width: 84, height: 84, borderRadius: 42, borderWidth: 3, borderColor: '#7FD0FF', backgroundColor: alpha('#7FD0FF', 0.15) }} /> : null}
        <Image source={kinFlying} style={{ width: 72, height: 72 }} contentFit="contain" />
      </View>

      <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Pause')} onPress={() => setMode('paused')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', ...shadow(scheme, 0.6) }}>
          <Text v="titleS">II</Text>
        </Pressable>
        <Text v="display" center style={{ flex: 1, color: sky === 'day' ? '#2B2148' : '#FFF6E6' }}>
          {game.score}
        </Text>
        <Pill icon="star" label={String(game.stars)} />
      </View>
      {!game.started ? (
        <View pointerEvents="none" style={{ position: 'absolute', bottom: H * 0.28, left: 0, right: 0, alignItems: 'center' }}>
          <Pill icon="play" label={t('Tap to start')} color="gold" />
        </View>
      ) : null}
      {game.combo >= 5 && game.combo % 5 < 2 ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: H * 0.2, left: 0, right: 0, alignItems: 'center' }}>
          <Text v="titleM" color="gold">
            {t('+{n} combo!', { n: game.combo })}
          </Text>
        </View>
      ) : null}
      {mode === 'paused' ? (
        <View style={{ position: 'absolute', inset: 0, backgroundColor: c.scrim, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
          <Text v="titleL" style={{ color: '#FFF6E6' }}>
            {t('Resting on a cloud')}
          </Text>
          <View style={{ alignSelf: 'stretch', gap: 10 }}>
            <Button label={t('Keep flying')} onPress={() => setMode('on')} />
            <Button v="soft" label={t('Stop')} onPress={() => router.back()} />
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}
