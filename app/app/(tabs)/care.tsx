import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Pet } from '@/pet/Pet';
import { PetStats } from '@/pet/Stats';
import { LevelUp } from '@/pet/LevelUp';
import type { Food } from '@/pet/engine';
import { usePet, useStage } from '@/state/pet';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha } from '@/theme/tokens';
import { Bubble, Card, Header, Label, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';

const foods: { id: Food; name: string; emoji: string; note: string }[] = [
  { id: 'berry', name: 'Moon berry', emoji: '🫐', note: 'A little snack' },
  { id: 'honey', name: 'Honey drop', emoji: '🍯', note: 'Sweet and happy' },
  { id: 'fish', name: 'Star fish', emoji: '🐟', note: 'Very filling' },
  { id: 'moonCake', name: 'Moon cake', emoji: '🥮', note: 'A treat!' },
  { id: 'starTea', name: 'Star tea', emoji: '🍵', note: 'Wakes me up' },
];

export default function Care() {
  const { c } = useTheme();
  const pet = usePet();
  const stage = useStage();
  const [line, setLine] = useState('Feed me, play with me, or tuck me in.');

  const eat = (f: (typeof foods)[number]) => {
    const ok = pet.feed(f.id);
    Haptics.impactAsync(ok ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setLine(ok ? `Yum, ${f.name.toLowerCase()}! Thank you!` : "I'm so full I could roll away.");
  };

  return (
    <Screen>
      <Header title="Care" back={false} />
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Bubble text={line} />
        <Pet stage={stage} size={180} sleepy={pet.asleep} />
      </View>
      <Card>
        <PetStats />
      </Card>

      <Label>FOOD</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {foods.map((f) => (
          <Pressable key={f.id} onPress={() => eat(f)} style={({ pressed }) => ({ width: '30%', flexGrow: 1, alignItems: 'center', gap: 4, padding: 12, borderRadius: 18, backgroundColor: pressed ? alpha(c.gold, 0.2) : c.bgSurface, borderWidth: 1, borderColor: c.borderSubtle })}>
            <Text style={{ fontSize: 30 }}>{f.emoji}</Text>
            <Text v="bodyS">{f.name}</Text>
            <Text v="label" color="textSecondary">
              {f.note}
            </Text>
          </Pressable>
        ))}
      </View>

      <Label>PLAY AND REST</Label>
      <Card style={{ gap: 4 }}>
        <Row icon="gamepad" title="Mini games" sub="Catch moons, match cards" right="chev" onPress={() => router.push('/games')} />
        <Row icon={pet.asleep ? 'sun' : 'moon'} iconColor="moon" title={pet.asleep ? 'Wake up' : 'Bedtime'} sub={pet.asleep ? 'Energy fills up while I sleep' : 'Tuck me in for a nap'} value={pet.asleep} onToggle={(v) => (v ? pet.sleep() : pet.wake())} />
      </Card>
      <Text v="bodyS" color="textSecondary" center>
        I never get sick and I'm never cross if you're away. I'll just be happy to see you.
      </Text>
      <LevelUp />
    </Screen>
  );
}
