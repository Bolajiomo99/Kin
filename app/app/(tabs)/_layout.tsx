import { Redirect, Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha } from '@/theme/tokens';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useSettings } from '@/state/settings';
import { useKeyboardVisible } from '@/lib/keyboard';
import { useT } from '@/i18n';

const tabs: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Den', icon: 'home' },
  { name: 'chat', title: 'Chat', icon: 'chat' },
  { name: 'tasks', title: 'Tasks', icon: 'tasks' },
  { name: 'care', title: 'Care', icon: 'heart' },
  { name: 'me', title: 'Me', icon: 'user' },
];

function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const { c } = useTheme();
  const tr = useT();
  const insets = useSafeAreaInsets();
  // Hide the tabs while typing so the message box sits right on the keyboard.
  if (useKeyboardVisible()) return null;
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.bgSurface, borderTopWidth: 1, borderTopColor: c.borderSubtle, paddingTop: 8, paddingBottom: insets.bottom + 8 }}>
      {state.routes.map((r, i) => {
        const t = tabs.find((x) => x.name === r.name);
        if (!t) return null;
        const on = state.index === i;
        return (
          <Pressable key={r.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => !on && navigateToTab(r.key)} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <View style={{ paddingHorizontal: 16, paddingVertical: 4, borderRadius: 999, backgroundColor: on ? alpha(c.gold, 0.16) : 'transparent' }}>
              <Icon name={t.icon} size={22} color={on ? 'gold' : 'textSecondary'} />
            </View>
            <Text v="label" color={on ? 'gold' : 'textSecondary'}>
              {tr(t.title)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const onboarded = useSettings((s) => s.onboarded);
  const sight = useSettings((s) => s.mode === 'sight');
  if (!onboarded) return <Redirect href="/onboarding" />;
  // Kin Sight has its own big, talking home.
  if (sight) return <Redirect href="/sight" />;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <Bar {...p} />}>
      {tabs.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.title }} />
      ))}
    </Tabs>
  );
}
