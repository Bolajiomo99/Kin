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
import { Onboard } from '@/ui/Onboard';
import { Text } from '@/ui/Text';

// The first choice: everyday Kin, or Kin Sight for people who are blind or can't see well.
// Kin says the choice out loud so someone who can't read the screen can still pick.

const INTRO =
  "Hi, I'm Kin. Before we start: if you are blind or can't see the screen well, tap the bottom half of the screen for Kin Sight, and I'll talk you through everything. For the normal Kin, tap the top half.";

export default function ModePick() {
  const t = useT();
  const { c } = useTheme();
  const set = useSettings((s) => s.set);
  const [mode, setMode] = useState<Mode>(useSettings.getState().mode);

  useEffect(() => {
    say(INTRO);
  }, []);

  const pick = (m: Mode) => {
    setMode(m);
    set({ mode: m, sight: { ...useSettings.getState().sight, speakAll: m === 'sight' } });
    say(m === 'sight' ? 'Kin Sight. Tap the bottom half again to go on.' : 'Kin. Tap Next to go on.');
  };

  const card = (m: Mode, icon: 'sparkles' | 'eye', title: string, body: string) => {
    const on = mode === m;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${title}. ${body}`}
        onPress={() => (on && m === 'sight' ? next() : pick(m))}
        style={{ flex: 1, minHeight: 160, borderRadius: 24, padding: 20, gap: 10, backgroundColor: on ? alpha(c.gold, 0.16) : c.bgSurface, borderWidth: 2, borderColor: on ? c.gold : c.borderSubtle }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name={icon} size={30} color={on ? c.gold : c.textSecondary} />
          <Text v="titleL">{title}</Text>
        </View>
        <Text color="textSecondary">{body}</Text>
      </Pressable>
    );
  };

  const next = () => router.push('/onboarding/name');

  return (
    <Onboard step={1} title={t('How will you use Kin?')} footer={<Button label={t('next')} onPress={next} />}>
      <View style={{ gap: 14, flex: 1 }}>
        {card('kin', 'sparkles', t('Kin'), t('Your little fox friend: chat, email, messages, reminders and games.'))}
        {card('sight', 'eye', t('Kin Sight'), t("For people who are blind or can't see well. Kin talks, reads, checks money, guides you and calls for help."))}
      </View>
    </Onboard>
  );
}
