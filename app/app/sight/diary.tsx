import { useState } from 'react';
import { speak } from '@/lib/sight';
import { diaryWhen } from '@/lib/everydayPure';
import { useListen } from '@/lib/listen';
import { useEveryday } from '@/state/everyday';
import { Button, Card, Header, Input, KinSays, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Kin's diary (design E3): what we did together, day by day, written by Kin. You can add a line too.

export default function Diary() {
  const t = useT();
  const diary = useEveryday((s) => s.diary);
  const note = useEveryday((s) => s.note);
  const [typed, setTyped] = useState('');
  const add = (line: string) => {
    if (!line.trim()) return;
    note(line.trim());
    setTyped('');
    speak(t('Saved in our diary.'));
  };
  const listen = useListen(add);
  const readDay = (i: number) => {
    const d = diary[i];
    if (d) speak(`${diaryWhen(d.day)}. ${d.lines.join('. ')}`);
  };

  return (
    <Screen footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Add something to today')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header eyebrow={t('You and Kin')} title={t('Kin’s diary')} />
      {!diary.length ? <KinSays text={t('Our diary is empty for now. Every time we read, play or walk together, I write it here.')} /> : <Button v="secondary" icon="volume" label={t('Read today')} onPress={() => readDay(0)} />}
      {diary.map((d, i) => (
        <Card key={d.day} onTouchEnd={() => readDay(i)} accessible accessibilityRole="button" accessibilityLabel={`${diaryWhen(d.day)}. ${d.lines.join('. ')}`}>
          <Text v="label">{diaryWhen(d.day)}</Text>
          {d.lines.map((l) => (
            <Text key={l} v="body">{`• ${l}`}</Text>
          ))}
        </Card>
      ))}
      <Input label={t('Or type a line')} value={typed} onChangeText={setTyped} onSubmitEditing={() => add(typed)} returnKeyType="done" />
    </Screen>
  );
}
