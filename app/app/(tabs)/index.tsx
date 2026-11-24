import { useEffect, useMemo } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Pet, type PetMood } from '@/pet/Pet';
import { LevelBar, PetStats } from '@/pet/Stats';
import { LevelUp } from '@/pet/LevelUp';
import { moodLine } from '@/pet/lines';
import { moodOf, levelOf } from '@/pet/engine';
import { usePet, useStage } from '@/state/pet';
import { useSettings } from '@/state/settings';
import { useTasks } from '@/state/tasks';
import { say } from '@/lib/voice';
import { Bubble, Button, Card, Chip, Row, Screen } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

// How Kin looks on the Den for each feeling.
const moodNames: Record<string, string> = { happy: 'Feeling happy', playful: 'Feeling playful', proud: 'Feeling proud', hungry: 'Feeling hungry', sleepy: 'Feeling sleepy', calm: 'Feeling calm' };
const denMood: Partial<Record<string, PetMood>> = { happy: 'happy', playful: 'happy', missedYou: 'happy', proud: 'flying', hungry: 'alert', sleepy: 'sleepy' };

export default function Den() {
  const t = useT();
  const { kinName, userName, language } = useSettings();
  const pet = usePet();
  const stage = useStage();
  const allTasks = useTasks((s) => s.tasks);
  const tasks = useMemo(() => allTasks.filter((t) => !t.done).slice(0, 3), [allTasks]);
  const hour = new Date().getHours();
  const mood = moodOf(pet, hour, { missed: pet.missed });
  const line = moodLine(language, mood, { user: userName, level: levelOf(pet.xp) }, hour);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && usePet.getState().open());
    return () => sub.remove();
  }, []);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text v="titleL">{kinName}</Text>
          <Text v="bodyS" color="textSecondary">
            {pet.asleep ? t('Sleeping…') : mood === 'missedYou' ? t('So happy you are here') : t(moodNames[mood] ?? 'Feeling happy')}
          </Text>
        </View>
        <Pressable accessibilityLabel={t('Settings')} hitSlop={10} onPress={() => router.push('/settings')}>
          <Icon name="sliders" />
        </Pressable>
      </View>

      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 8 }}>
        <Bubble text={pet.asleep ? t('Zzz…') : line} />
        <Pressable
          accessibilityLabel={t('Pat {kin}', { kin: kinName })}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            if (pet.asleep) return;
            pet.pat();
            say(line);
          }}
          onLongPress={() => router.push('/(tabs)/chat')}
        >
          <Pet stage={stage} size={250} sleepy={pet.asleep || mood === 'sleepy'} mood={denMood[mood] ?? 'idle'} />
        </Pressable>
      </View>

      <Card style={{ gap: 14 }}>
        <PetStats />
        <LevelBar />
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip icon="bowl" label={t('Feed')} onPress={() => router.push('/(tabs)/care')} />
        <Chip icon="gamepad" label={t('Play')} onPress={() => router.push('/games')} />
        <Chip icon={pet.asleep ? 'sun' : 'moon'} label={pet.asleep ? t('Wake up') : t('Sleep')} onPress={() => (pet.asleep ? pet.wake() : pet.sleep())} />
        <Chip icon="chat" label={t('Talk')} onPress={() => router.push('/(tabs)/chat')} />
        <Chip icon="laptop" label={t('Laptop')} onPress={() => router.push('/laptop')} />
      </View>

      <Card style={{ gap: 4 }}>
        <Row icon="tasks" title={t('Today')} sub={tasks.length ? t('To do: {n}', { n: tasks.length }) : t('Nothing on your plate')} right="chev" onPress={() => router.push('/(tabs)/tasks')} />
        {tasks.map((t) => (
          <Text key={t.id} v="bodyS" color="textSecondary" style={{ paddingLeft: 46 }}>
            • {t.title}
          </Text>
        ))}
      </Card>
      {pet.missed ? <Button v="ghost" label={t('Hi Kin!')} onPress={() => pet.clearLevelUp()} /> : null}
      <LevelUp />
    </Screen>
  );
}
