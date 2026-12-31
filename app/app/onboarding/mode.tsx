import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useT } from '@/i18n';
import { useSettings, type Mode } from '@/state/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha } from '@/theme/tokens';
import { say } from '@/lib/voice';
import { Button } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { Pet } from '@/pet/Pet';
import { shadow } from '@/theme/tokens';
import { Onboard } from '@/ui/Onboard';
import { Text } from '@/ui/Text';

// The first choice: everyday Kin, or Kin Sight for people who are blind or can't see well.
// Kin says the choice out loud so someone who can't read the screen can still pick.

const INTRO =
  "Hi, I'm Kin. Before we start: if you are blind or can't see the screen well, tap the bottom half of the screen for Kin Sight, and I'll talk you through everything. For the normal Kin, tap the top half.";

export default function ModePick() {
  const t = useT();
  const { c, scheme } = useTheme();
  const set = useSettings((s) => s.set);
  const [mode, setMode] = useState<Mode>(useSettings.getState().mode);

  useEffect(() => {
    say(INTRO);
  }, []);

  const pick = (m: Mode) => {
    setMode(m);
    set({ mode: m, sight: { ...useSettings.getState().sight, speakAll: m === 'sight' } });
    say(m === 'sight' ? 'Kin Sight. Tap the bottom half again and I will set everything up with you.' : 'Kin. Tap Next to go on.');
  };

  const card = (m: Mode, icon: 'sparkles' | 'eye', title: string, body: string) => {
    const on = mode === m;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${title}. ${body}`}
        onPress={() => (on && m === 'sight' ? next() : pick(m))}
        onLongPress={() => (pick(m), next())}
        style={{ flex: 1, minHeight: 160, borderRadius: 26, padding: 20, gap: 10, backgroundColor: on ? alpha(c.gold, 0.16) : c.surface, borderWidth: 2.5, borderColor: on ? c.gold : 'transparent', ...shadow(scheme) }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(m === 'sight' ? c.sky : c.gold, 0.2) }}>
            <Icon name={icon} size={28} color={m === 'sight' ? c.sky : c.gold} />
          </View>
          <Text v="titleL" style={{ flex: 1 }}>{title}</Text>
          <Pet stage="hatchling" size={56} mood={m === 'sight' ? 'listening' : 'happy'} still />
        </View>
        <Text color="soft">{body}</Text>
      </Pressable>
    );
  };

  const next = () => router.push(useSettings.getState().mode === 'sight' ? '/onboarding/sight' : '/onboarding/name');

  return (
    <Onboard step={1} title={t('How will you use Kin?')} footer={<Button label={t('next')} onPress={next} />}>
      <View style={{ gap: 14, flex: 1 }}>
        {card('kin', 'sparkles', t('Kin'), t('Your little fox friend: chat, email, messages, reminders and games.'))}
        {card('sight', 'eye', t('Kin Sight'), t("For people who are blind or can't see well. Kin talks, reads, checks money, guides you and calls for help."))}
      </View>
    </Onboard>
  );
}
