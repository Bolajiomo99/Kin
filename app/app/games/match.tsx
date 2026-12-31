import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useFinishGame, type GameResult } from '@/games/finish';
import { useTheme } from '@/theme/ThemeProvider';
import { GameOver } from '@/pet/GameOver';
import { Header, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const faces = ['🌙', '⭐', '🦊', '🍯', '🫐', '✨'];
type Card = { id: number; face: string; open: boolean; done: boolean };

const deal = (): Card[] =>
  [...faces, ...faces]
    .map((face, i) => ({ id: i, face, open: false, done: false, r: Math.random() }))
    .sort((a, b) => a.r - b.r)
    .map(({ r, ...c }) => c);

export default function Match() {
  const t = useT();
  const { c } = useTheme();
  const finish = useFinishGame();
  const [result, setResult] = useState<GameResult | null>(null);
  const [cards, setCards] = useState(deal);
  const [picked, setPicked] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const won = cards.every((x) => x.done);

  const again = useCallback(() => {
    setCards(deal());
    setPicked([]);
    setMoves(0);
    setResult(null);
  }, []);

  // Fewer moves is better, so points count down from 32. Every win still gives a few stars.
  useEffect(() => {
    if (won) setResult(finish('match', Math.max(4, 32 - moves)));
  }, [won, moves, finish]);

  const flip = (i: number) => {
    if (picked.length === 2 || cards[i].open || cards[i].done) return;
    Haptics.selectionAsync().catch(() => {});
    const next = cards.map((x, j) => (j === i ? { ...x, open: true } : x));
    const p = [...picked, i];
    setCards(next);
    setPicked(p);
    if (p.length === 2) {
      setMoves((m) => m + 1);
      const [a, b] = p;
      setTimeout(() => {
        setCards((cs) => cs.map((x, j) => (j === a || j === b ? (cs[a].face === cs[b].face ? { ...x, done: true } : { ...x, open: false }) : x)));
        setPicked([]);
      }, 650);
    }
  };

  return (
    <Screen>
      <Header title={t('Star match')} right={<Text color="soft">{t('{n} moves', { n: moves })}</Text>} />
      {won ? (
        <GameOver score={t('{n} moves', { n: moves })} best={result ? t('{n} moves', { n: 32 - result.best }) : undefined} stars={result?.stars} newBest={result?.newBest} again={again} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
          {cards.map((card, i) => (
            <Pressable key={card.id} accessibilityRole="button" accessibilityLabel={`${i + 1}${card.open || card.done ? `, ${card.face}` : ''}`} accessibilityState={{ disabled: card.done }} onPress={() => flip(i)} style={{ width: '30%', aspectRatio: 0.8, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: card.open || card.done ? c.surface : c.gold, opacity: card.done ? 0.5 : 1, borderBottomWidth: card.open || card.done ? 0 : 4, borderBottomColor: c.goldDeep }}>
              <Text style={{ fontSize: 34 }}>{card.open || card.done ? card.face : ''}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}
