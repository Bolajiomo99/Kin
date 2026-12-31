import { View } from 'react-native';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { speak, leaving } from '@/lib/sight';
import { Header, KinSays, Option, Screen, Text } from '@/ui/sight/kit';
import type { GIconName, Tint } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Everything else Kin Sight can do, in friendly groups. Each card says what it does.

type Item = { title: string; sub: string; icon: GIconName; tint: Tint; go: () => void };

export default function More() {
  const t = useT();
  const push = (pathname: string, params?: Record<string, string>) => () => router.push({ pathname: pathname as never, params });

  const groups: [string, Item[]][] = [
    [
      t('See and read'),
      [
        { title: t('Fill a form'), sub: t('Kin reads it, asks you, and keeps the answers'), icon: 'doc', tint: 'sky', go: push('/sight/form') },
        { title: t('Read a medicine label'), sub: t('Name, dose and expiry date'), icon: 'pill', tint: 'pink', go: push('/sight/look', { mode: 'medicine' }) },
        { title: t('Colours'), sub: t('Do my clothes match?'), icon: 'eye', tint: 'lav', go: push('/sight/look', { mode: 'color' }) },
        { title: t('Who is in front of me?'), sub: t('How many people, where, and what they are doing'), icon: 'people', tint: 'peach', go: push('/sight/look', { mode: 'people' }) },
        { title: t('My things'), sub: t('Point at a pack or a sticker, and hear its name'), icon: 'tag', tint: 'gold', go: push('/sight/things') },
        { title: t('Find the light'), sub: t('Is the light on? Works offline'), icon: 'bulb', tint: 'gold', go: push('/sight/light') },
      ],
    ],
    [
      t('Every day'),
      [
        { title: t('My medicine'), sub: t('Reminders, and did I take it?'), icon: 'pill', tint: 'pink', go: push('/sight/pills') },
        { title: t('Office work'), sub: t('Email, my day, and letters by voice'), icon: 'mail', tint: 'sky', go: push('/sight/office') },
        { title: t('My business'), sub: t('Say what you sold, hear your total'), icon: 'shop', tint: 'gold', go: push('/sight/business') },
        { title: t('Study with Kin'), sub: t('Notes, books and quizzes'), icon: 'cap', tint: 'sky', go: push('/sight/learn') },
        { title: t('Find me work'), sub: t('Jobs, your CV and applications'), icon: 'job', tint: 'gold', go: push('/sight/jobs') },
        { title: t('Money care'), sub: t('Watch your bank, savings goals, safety lock'), icon: 'piggy', tint: 'mint', go: push('/sight/money-care') },
      ],
    ],
    [
      t('Getting around and staying safe'),
      [
        { title: t('Walk somewhere'), sub: t('Step by step. Keep your cane with you'), icon: 'pin', tint: 'mint', go: push('/sight/walk') },
        { title: t('Where am I?'), sub: t('Your street, and which way your saved places are'), icon: 'star', tint: 'sky', go: push('/sight/places', { said: 'where am i' }) },
        { title: t('Weather'), sub: t('Rain, heat and floods before you go out'), icon: 'sun', tint: 'gold', go: push('/sight/weather') },
        { title: t('Check a message'), sub: t('Is it a scam?'), icon: 'shield', tint: 'coral', go: push('/sight/scam') },
        { title: t('My people'), sub: t('Who Kin calls for help, and the phone line'), icon: 'people', tint: 'lav', go: push('/sight/people') },
        { title: t('Talk to a volunteer'), sub: t('A real person who can see'), icon: 'phone', tint: 'mint', go: push('/sight/volunteer') },
      ],
    ],
    [
      t('Fun'),
      [
        { title: t('Games'), sub: t('Echo Trail and Kin Asks'), icon: 'game', tint: 'pink', go: push('/sight/games') },
        { title: t('Today with Kin'), sub: t('A story, a riddle, good news'), icon: 'gift', tint: 'peach', go: push('/sight/today') },
        { title: t('Kin’s diary'), sub: t('What we did together'), icon: 'book', tint: 'gold', go: push('/sight/diary') },
      ],
    ],
    [
      t('You and Kin'),
      [
        { title: t('Is everything working?'), sub: t('Kin checks itself and tells you what to fix'), icon: 'check', tint: 'mint', go: push('/sight/check') },
        { title: t('Settings'), sub: t('Voice speed, colours, text size, SOS'), icon: 'gear', tint: 'lav', go: push('/sight/settings') },
        { title: t('Your voice and “Hey Kin”'), sub: t('Kin answers only you'), icon: 'wave', tint: 'sky', go: push('/voice/setup') },
        { title: t('My laptop'), sub: t('Control your laptop and share the clipboard'), icon: 'laptop', tint: 'sky', go: push('/laptop') },
        { title: t('Everyday Kin'), sub: t('Chat, email and messages'), icon: 'chat', tint: 'peach', go: push('/(tabs)/chat') },
      ],
    ],
  ];

  useEffect(() => {
    speak(t('More things I can do. Touch a card to hear it, then touch again to open.'));
    return leaving;
  }, [t]);

  return (
    <Screen>
      <Header title={t('More')} />
      {groups.map(([name, items]) => (
        <View key={name} style={{ gap: 12 }}>
          <Text v="titleM" color="lav" accessibilityRole="header">
            {name}
          </Text>
          {items.map((i) => (
            <Option key={i.title} title={i.title} sub={i.sub} icon={i.icon} tint={i.tint} onPress={i.go} />
          ))}
        </View>
      ))}
      <KinSays text={t('Say what you need any time. Hold the screen and talk to me.')} />
    </Screen>
  );
}
