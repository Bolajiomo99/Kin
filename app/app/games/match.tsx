import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { usePet } from '@/state/pet';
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
  const play = usePet((s) => s.play);
  const [cards, setCards] = useState(deal);
  const [picked, setPicked] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const won = cards.every((x) => x.done);

  const again = useCallback(() => {
    setCards(deal());
    setPicked([]);
    setMoves(0);
  }, []);

  useEffect(() => {
    if (won) play(Math.max(0, Math.min(1, (24 - moves) / 16)));
  }, [won, moves, play]);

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
      <Header title={t('Star match')} right={<Text color="textSecondary">{t('{n} moves', { n: moves })}</Text>} />
      {won ? (
        <GameOver score={t('{n} moves', { n: moves })} again={again} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
          {cards.map((card, i) => (
            <Pressable key={card.id} onPress={() => flip(i)} style={{ width: '30%', aspectRatio: 0.8, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: card.open || card.done ? c.bgRaised : c.gold, opacity: card.done ? 0.5 : 1, borderWidth: 1, borderColor: c.borderSubtle }}>
              <Text style={{ fontSize: 34 }}>{card.open || card.done ? card.face : ''}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}
