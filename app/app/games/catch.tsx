import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinishGame, type GameResult } from '@/games/finish';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha } from '@/theme/tokens';
import { GameOver } from '@/pet/GameOver';
import { Button, Header, Screen } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const ROUND = 30;
type Moon = { id: number; x: number; y: number; born: number };

export default function Catch() {
  const t = useT();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const finish = useFinishGame();
  const [result, setResult] = useState<GameResult | null>(null);
  const area = { w: width - 40, h: 420 };
  const [state, setState] = useState<'ready' | 'on' | 'over'>('ready');
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(ROUND);
  const [moons, setMoons] = useState<Moon[]>([]);
  const next = useRef(0);

  const start = useCallback(() => {
    setScore(0);
    setLeft(ROUND);
    setMoons([]);
    setState('on');
  }, []);

  useEffect(() => {
    if (state !== 'on') return;
    const tick = setInterval(() => setLeft((l) => l - 1), 1000);
    const spawn = setInterval(() => {
      const now = Date.now();
      setMoons((ms) => [...ms.filter((m) => now - m.born < 1600), { id: next.current++, x: Math.random() * (area.w - 56), y: Math.random() * (area.h - 56), born: now }]);
    }, 650);
    return () => {
      clearInterval(tick);
      clearInterval(spawn);
    };
  }, [state, area.w, area.h]);

  useEffect(() => {
    if (state === 'on' && left <= 0) {
      setState('over');
      setResult(finish('catch', score));
    }
  }, [left, state, score, finish]);

  if (state === 'over')
    return (
      <Screen>
        <Header title={t('Catch the moons')} />
        <GameOver score={t('{n} moons', { n: score })} best={t('{n} moons', { n: result?.best ?? score })} stars={result?.stars} newBest={result?.newBest} again={start} />
      </Screen>
    );

  return (
    <Screen>
      <Header title={t('Catch the moons')} right={<Text v="titleM" color="gold">{state === 'on' ? `${left}s` : ''}</Text>} />
      <Text v="titleL" center>
        {score}
      </Text>
      <View style={{ width: area.w, height: area.h, borderRadius: 24, backgroundColor: c.surface, overflow: 'hidden' }}>
        {state === 'ready' ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }}>
            <Text center color="soft">
              {t('Tap as many moons as you can in {n} seconds.', { n: ROUND })}
            </Text>
            <Button label={t('Start')} onPress={start} />
          </View>
        ) : (
          moons.map((m) => (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              accessibilityLabel="🌙"
              onPressIn={() => {
                Haptics.selectionAsync().catch(() => {});
                setScore((s) => s + 1);
                setMoons((ms) => ms.filter((x) => x.id !== m.id));
              }}
              style={{ position: 'absolute', left: m.x, top: m.y, width: 56, height: 56, borderRadius: 28, backgroundColor: alpha(c.gold, 0.22), alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="moon" size={30} color="gold" />
            </Pressable>
          ))
        )}
      </View>
    </Screen>
  );
}
