import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTasks, type Task } from '@/state/tasks';
import { useChat } from '@/state/chat';
import { usePet } from '@/state/pet';
import { useTheme } from '@/theme/ThemeProvider';
import { tint } from '@/theme/tokens';
import { Bubble, Card, Header, IconBox, Input, Label, Screen } from '@/ui/kit';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { formatLocale, useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import type { ColorName } from '@/theme/tokens';

const when = (t: Task, tr: ReturnType<typeof useT>, loc: string) => {
  if (!t.due) return null;
  const d = new Date(t.due);
  const same = d.toDateString() === new Date().toDateString();
  const time = d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  return same ? tr('Today {time}', { time }) : `${d.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' })} ${time}`;
};

/** Everything Kin can look after for you, one tap away. */
const HELPERS: { icon: IconName; color: ColorName; name: string; to: string }[] = [
  { icon: 'mail', color: 'sky', name: 'Email', to: '/assistant/email' },
  { icon: 'calendar', color: 'peach', name: 'Calendar', to: '/assistant/calendar' },
  { icon: 'share', color: 'lav', name: 'Socials', to: '/assistant/social' },
  { icon: 'clock', color: 'mint', name: 'Routines', to: '/assistant/routines' },
  { icon: 'apps', color: 'gold', name: 'Phone helper', to: '/helper' },
  { icon: 'sparkles', color: 'sky', name: 'Credits', to: '/credits' },
  { icon: 'laptop', color: 'lav', name: 'Laptop', to: '/laptop' },
  { icon: 'wallet', color: 'gold', name: 'Money', to: '/money' },
  { icon: 'file', color: 'sky', name: 'Jobs', to: '/jobs' },
  { icon: 'book', color: 'peach', name: 'Saved', to: '/assistant/saved' },
];

function TaskRow({ t }: { t: Task }) {
  const tr = useT();
  const loc = formatLocale[useSettings((s) => s.language)];
  const { c } = useTheme();
  const { toggle, remove } = useTasks();
  const late = !t.done && t.due && t.due < Date.now();
  const tick = async () => {
    const finishing = !t.done;
    await toggle(t.id);
    if (finishing) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      usePet.getState().helped(2, 'task');
    }
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={t.title} onPress={tick} hitSlop={8} style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2.5, borderColor: t.done ? c.mint : c.line, backgroundColor: t.done ? c.mint : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {t.done ? <Icon name="check" size={16} color="#fff" /> : null}
      </Pressable>
      <View style={{ flex: 1, gap: 2 }}>
        <Text v="bodyBold" style={t.done ? { textDecorationLine: 'line-through', opacity: 0.5 } : undefined}>
          {t.title}
        </Text>
        {when(t, tr, loc) || t.by === 'kin' ? (
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            {when(t, tr, loc) ? (
              <Text v="bodyS" color={late ? 'danger' : 'soft'}>
                {when(t, tr, loc)}
              </Text>
            ) : null}
            {t.by === 'kin' ? (
              <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: tint(c.lav) }}>
                <Text v="tiny" color="lav">
                  {tr('added by Kin')}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      <Pressable accessibilityLabel={tr('Delete')} onPress={() => remove(t.id)} hitSlop={8}>
        <Icon name="trash" size={18} color="soft" />
      </Pressable>
    </View>
  );
}

export default function Tasks() {
  const t = useT();
  const tasks = useTasks((s) => s.tasks);
  const add = useTasks((s) => s.add);
  const send = useChat((s) => s.send);
  const [text, setText] = useState('');
  const open = tasks.filter((t) => !t.done).sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity));
  const done = tasks.filter((t) => t.done).slice(0, 20);
  const today = open.filter((x) => x.due && new Date(x.due).toDateString() === new Date().toDateString()).length;

  const submit = async () => {
    const task = text.trim();
    if (!task) return;
    setText('');
    // Anything with a time in it goes to Kin, who understands "tomorrow at 5" in any language.
    if (/\d|\b(at|on|tomorrow|tonight|today|next|every|demain|morgen|heute|mañana|hoy|tumoro|today)\b|明天|今天|今晚|每天|غدا|غدًا|اليوم|الساعة|كل يوم/i.test(task)) {
      router.push('/(tabs)/chat');
      send(t('Add a reminder: {task}', { task }));
    } else await add({ title: task });
  };

  return (
    <Screen tabs>
      <Header title={t('Tasks')} back={false} />
      <Bubble text={open.length ? t('{n} things to do, {today} of them today. We got this!', { n: open.length, today }) : t('All clear! Tell me anything you need to remember.')} />
      <Input value={text} onChangeText={setText} placeholder={t('Add a task, e.g. "call mum at 6pm"')} icon="plus" onSubmitEditing={submit} returnKeyType="done" />
      <Label>{t('Kin can help with')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
        {HELPERS.map((h) => (
          <Pressable key={h.to} accessibilityRole="button" accessibilityLabel={t(h.name)} onPress={() => router.push(h.to as Href)} style={{ width: '23%', alignItems: 'center', gap: 6 }}>
            <IconBox name={h.icon} color={h.color} />
            <Text v="tiny" center numberOfLines={1}>
              {t(h.name)}
            </Text>
          </Pressable>
        ))}
      </View>
      <Label>{t('To do · {n}', { n: open.length })}</Label>
      <Card>{open.length ? open.map((t) => <TaskRow key={t.id} t={t} />) : <Text color="soft">{t('Nothing yet. Type above or just tell me.')}</Text>}</Card>
      {done.length ? (
        <>
          <Label>{t('Done')}</Label>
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
