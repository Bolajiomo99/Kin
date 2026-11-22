import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTasks, type Task } from '@/state/tasks';
import { useChat } from '@/state/chat';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, Chip, Header, Input, Label, Screen } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

const when = (t: Task) => {
  if (!t.due) return null;
  const d = new Date(t.due);
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return same ? `Today ${time}` : `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })} ${time}`;
};

function TaskRow({ t }: { t: Task }) {
  const { c } = useTheme();
  const { toggle, remove } = useTasks();
  const late = !t.done && t.due && t.due < Date.now();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} onPress={() => toggle(t.id)} hitSlop={8} style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: t.done ? c.success : c.borderSubtle, backgroundColor: t.done ? c.success : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {t.done ? <Icon name="check" size={16} color="#fff" /> : null}
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={t.done ? { textDecorationLine: 'line-through', opacity: 0.5 } : undefined}>{t.title}</Text>
        {when(t) || t.by === 'kin' ? (
          <Text v="bodyS" color={late ? 'warning' : 'textSecondary'}>
            {[when(t), t.by === 'kin' ? 'added by Kin' : null].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </View>
      <Pressable accessibilityLabel="Delete" onPress={() => remove(t.id)} hitSlop={8}>
        <Icon name="trash" size={18} color="textSecondary" />
      </Pressable>
    </View>
  );
}

export default function Tasks() {
  const tasks = useTasks((s) => s.tasks);
  const add = useTasks((s) => s.add);
  const send = useChat((s) => s.send);
  const [text, setText] = useState('');
  const open = tasks.filter((t) => !t.done).sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity));
  const done = tasks.filter((t) => t.done).slice(0, 20);

  const submit = async () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    // Anything with a time in it goes to Kin, who understands "tomorrow at 5".
    if (/\b(at|on|tomorrow|tonight|today|next|in \d+|every|\d{1,2}(:\d{2})?\s?(am|pm))\b/i.test(t)) {
      router.push('/(tabs)/chat');
      send(`Add a reminder: ${t}`);
    } else await add({ title: t });
  };

  return (
    <Screen>
      <Header title="Tasks" back={false} />
      <Input value={text} onChangeText={setText} placeholder='Add a task, e.g. "call mum at 6pm"' icon="plus" onSubmitEditing={submit} returnKeyType="done" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip icon="mail" label="Email" onPress={() => router.push('/assistant/email')} />
        <Chip icon="calendar" label="Calendar" onPress={() => router.push('/assistant/calendar')} />
        <Chip icon="share" label="Socials" onPress={() => router.push('/assistant/social')} />
        <Chip icon="play" label="Saved" onPress={() => router.push('/assistant/saved')} />
        <Chip icon="clock" label="Routines" onPress={() => router.push('/assistant/routines')} />
      </View>
      <Label>{`TO DO · ${open.length}`}</Label>
      <Card>
        {open.length ? open.map((t) => <TaskRow key={t.id} t={t} />) : <Text color="textSecondary">All clear! Tell me anything you need to remember.</Text>}
      </Card>
      {done.length ? (
        <>
          <Label>DONE</Label>
          <Card>
            {done.map((t) => (
              <TaskRow key={t.id} t={t} />
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
