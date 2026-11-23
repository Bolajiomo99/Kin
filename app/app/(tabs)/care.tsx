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
import { useT } from '@/i18n';

const foods: { id: Food; name: string; emoji: string; note: string }[] = [
  { id: 'berry', name: 'Moon berry', emoji: '🫐', note: 'A little snack' },
  { id: 'honey', name: 'Honey drop', emoji: '🍯', note: 'Sweet and happy' },
  { id: 'fish', name: 'Star fish', emoji: '🐟', note: 'Very filling' },
  { id: 'moonCake', name: 'Moon cake', emoji: '🥮', note: 'A treat!' },
  { id: 'starTea', name: 'Star tea', emoji: '🍵', note: 'Wakes me up' },
];

export default function Care() {
  const t = useT();
  const { c } = useTheme();
  const pet = usePet();
  const stage = useStage();
  const [line, setLine] = useState<string | null>(null);

  const eat = (f: (typeof foods)[number]) => {
    const ok = pet.feed(f.id);
    Haptics.impactAsync(ok ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setLine(ok ? t('Yum, {food}! Thank you!', { food: t(f.name) }) : t("I'm so full I could roll away."));
  };

  return (
    <Screen>
      <Header title={t('Care')} back={false} />
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Bubble text={line ?? t('Feed me, play with me, or tuck me in.')} />
        <Pet stage={stage} size={180} sleepy={pet.asleep} />
      </View>
      <Card>
        <PetStats />
      </Card>

      <Label>{t('FOOD')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {foods.map((f) => (
          <Pressable key={f.id} onPress={() => eat(f)} style={({ pressed }) => ({ width: '30%', flexGrow: 1, alignItems: 'center', gap: 4, padding: 12, borderRadius: 18, backgroundColor: pressed ? alpha(c.gold, 0.2) : c.bgSurface, borderWidth: 1, borderColor: c.borderSubtle })}>
            <Text style={{ fontSize: 30 }}>{f.emoji}</Text>
            <Text v="bodyS">{t(f.name)}</Text>
            <Text v="label" color="textSecondary">
              {t(f.note)}
            </Text>
          </Pressable>
        ))}
      </View>

      <Label>{t('PLAY AND REST')}</Label>
      <Card style={{ gap: 4 }}>
        <Row icon="gamepad" title={t('Mini games')} sub={t('Catch moons, match cards')} right="chev" onPress={() => router.push('/games')} />
        <Row icon={pet.asleep ? 'sun' : 'moon'} iconColor="moon" title={pet.asleep ? t('Wake up') : t('Bedtime')} sub={pet.asleep ? t('Energy fills up while I sleep') : t('Tuck me in for a nap')} value={pet.asleep} onToggle={(v) => (v ? pet.sleep() : pet.wake())} />
      </Card>
      <Text v="bodyS" color="textSecondary" center>
        {t("I never get sick and I'm never cross if you're away. I'll just be happy to see you.")}
      </Text>
      <LevelUp />
    </Screen>
  );
}
