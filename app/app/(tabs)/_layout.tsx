import { Redirect, Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { shadow, tint } from '@/theme/tokens';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useSettings } from '@/state/settings';
import { useKeyboardVisible } from '@/lib/keyboard';
import { useT } from '@/i18n';

// Den, Play, a big Talk button in the middle, Tasks and Me.
const tabs: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Den', icon: 'home' },
  { name: 'play', title: 'Play', icon: 'gamepad' },
  { name: 'chat', title: 'Talk', icon: 'mic' },
  { name: 'tasks', title: 'Tasks', icon: 'tasks' },
  { name: 'me', title: 'Me', icon: 'user' },
];

function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const { c, scheme } = useTheme();
  const tr = useT();
  const insets = useSafeAreaInsets();
  // Hide the tabs while typing so the message box sits right on the keyboard.
  if (useKeyboardVisible()) return null;
  return (
    <View style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: 30, paddingVertical: 8, paddingHorizontal: 6, ...shadow(scheme, 1.4) }}>
        {state.routes.map((r, i) => {
          const t = tabs.find((x) => x.name === r.name);
          if (!t) return null;
          const on = state.index === i;
          const go = () => {
            Haptics.selectionAsync().catch(() => {});
            if (!on) navigateToTab(r.key);
          };
          if (t.name === 'chat')
            return (
              <View key={r.key} style={{ flex: 1, alignItems: 'center' }}>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityLabel={tr('Talk to Kin')}
                  accessibilityState={{ selected: on }}
                  onPress={go}
                  style={({ pressed }) => ({ marginTop: -34, width: 68, height: 68, borderRadius: 34, backgroundColor: c.gold, borderWidth: 5, borderColor: c.surface, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }], ...shadow(scheme, 1.6) })}
                >
                  <Icon name="mic" size={28} color="onGold" strokeWidth={2.4} />
                </Pressable>
              </View>
            );
          return (
            <Pressable key={r.key} accessibilityRole="tab" accessibilityLabel={tr(t.title)} accessibilityState={{ selected: on }} onPress={go} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
              <View style={{ width: 44, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? tint(c.gold) : 'transparent' }}>
                <Icon name={t.icon} size={22} color={on ? 'gold' : 'soft'} />
              </View>
              <Text v="tiny" color={on ? 'gold' : 'soft'}>
                {tr(t.title)}
              </Text>
            </Pressable>
          );
        })}
      </View>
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
