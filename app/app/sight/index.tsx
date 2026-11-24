import { useCallback, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha } from '@/theme/tokens';
import { useSettings } from '@/state/settings';
import { useListen } from '@/lib/listen';
import { useLaptop } from '@/lib/laptop';
import { laptopWish } from '@/lib/laptopWish';
import { brainRoute } from '@/brain/agent';
import { buzz, chatAnswer, greeting, quiet, routeWish, speak, useSight } from '@/lib/sight';
import { Screen } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { SightAnswer, SightTile } from '@/ui/SightTile';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

// Kin Sight home: big tiles that speak, and one huge hold-to-talk button under the thumb.

let greeted = false;

export default function SightHome() {
  const t = useT();
  const { c } = useTheme();
  const name = useSettings((s) => s.userName);
  const hand = useSettings((s) => s.sight.hand);
  const volunteer = useSight((s) => s.status?.volunteer);
  const laptops = useLaptop((s) => s.laptops);
  const [answer, setAnswer] = useState('');
  const [thinking, setThinking] = useState(false);
  const busy = useRef(false);
  /** Shutting the laptop down waits for a spoken yes. */
  const pendingYes = useRef<import('@/lib/laptop').Job | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!greeted) {
        greeted = true;
        speak(greeting(name));
      }
      return () => quiet();
    }, [name]),
  );

  const go = (pathname: string, params?: Record<string, string>) => router.push({ pathname: pathname as never, params });

  const onSaid = async (said: string) => {
    if (!said.trim() || busy.current) return;
    busy.current = true;
    setAnswer('');
    try {
      if (pendingYes.current) {
        const job = pendingYes.current;
        pendingYes.current = null;
        if (/\b(yes|yeah|ok|okay|sure|do it|oui|ja|sí|si|bẹẹni|eh)\b/i.test(said)) {
          const r = await useLaptop.getState().job({ ...job, confirmed: true } as never);
          const line = r.note ?? 'Done. I told the laptop.';
          setAnswer(line);
          return speak(line);
        }
        setAnswer('Okay, I left the laptop alone.');
        return speak('Okay, I left the laptop alone.');
      }
      const r = routeWish(said);
      if (r && 'laptop' in r) {
        if (!laptops.length) {
          speak("You haven't linked a laptop yet. I'll open the laptop page so someone can help you link it.");
          go('/laptop');
          return;
        }
        setThinking(true);
        const out = await laptopWish(r.laptop, { confirmed: false });
        const needsYes = !out.ok ? out.needsYes : undefined;
        if (needsYes) pendingYes.current = needsYes;
        const line = needsYes ? `${out.say} Are you sure? Hold the button and say yes, or say no.` : out.say;
        setAnswer(line);
        speak(line);
        return;
      }
      if (r) return go(r.pathname, r.params);
      if (!brainRoute()) {
        const line = 'I need you to sign in or add a key before I can answer that. Ask someone to help you in Settings.';
        setAnswer(line);
        return speak(line);
      }
      setThinking(true);
      const text = await chatAnswer(said);
      setAnswer(text);
      speak(text);
    } catch {
      const line = "Sorry, I couldn't do that just now. Please try again.";
      setAnswer(line);
      speak(line);
    } finally {
      setThinking(false);
      busy.current = false;
    }
  };

  const listen = useListen((text) => onSaid(text));

  const talk = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={listen.listening ? t("I'm listening. Let go when you're done.") : t('Hold to talk to Kin')}
      onPressIn={() => {
        quiet();
        buzz();
        listen.start();
      }}
      onPressOut={() => listen.listening && listen.stop()}
      style={{ height: 120, borderRadius: 32, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: listen.listening ? c.gold : alpha(c.gold, 0.2), borderWidth: 3, borderColor: c.gold, alignSelf: hand === 'left' ? 'flex-start' : 'flex-end', width: '100%' }}
    >
      <Icon name="mic" size={40} color={listen.listening ? c.textOnAccent : c.gold} />
      <Text v="titleM" color={listen.listening ? 'textOnAccent' : 'textPrimary'}>
        {listen.listening ? t('Listening…') : thinking ? t('Thinking…') : t('Hold to talk')}
      </Text>
    </Pressable>
  );

  return (
    <Screen footer={talk}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <Text v="titleL" accessibilityRole="header">
          {t('Kin Sight')}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Say the choices again')} onPress={() => speak(greeting(name))} style={{ padding: 10 }}>
          <Icon name="volume" size={28} color={c.gold} />
        </Pressable>
      </View>
      {listen.partial ? <Text color="textSecondary">{listen.partial}</Text> : null}
      <SightAnswer text={answer} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
        <SightTile id="sos" wide icon="sos" color="danger" label={t('SOS: get help')} hint={t('Tells your people where you are')} onPress={() => go('/sight/sos', { kind: 'sos' })} />
        <SightTile id="read" icon="file" label={t('Read')} hint={t('Point the camera at text')} onPress={() => go('/sight/look', { mode: 'read' })} />
        <SightTile id="money" icon="wallet" color="success" label={t('Money notes')} hint={t('Which naira notes you are holding')} onPress={() => go('/sight/look', { mode: 'money' })} />
        <SightTile id="around" icon="eye" color="moon" label={t("What's around me")} onPress={() => go('/sight/look', { mode: 'around' })} />
        <SightTile id="medicine" icon="heart" color="danger" label={t('Medicine')} hint={t('Name, dose and expiry date')} onPress={() => go('/sight/look', { mode: 'medicine' })} />
        <SightTile id="send" icon="send" color="success" label={t('Send money')} hint={t('Kin reads everything back before it goes')} onPress={() => go('/sight/money')} />
        <SightTile id="walk" icon="pin" color="moon" label={t('Walk somewhere')} hint={t('Step by step. Keep your cane with you')} onPress={() => go('/sight/walk')} />
        <SightTile id="weather" icon="sun" color="warning" label={t('Weather')} onPress={() => go('/sight/weather')} />
        <SightTile id="scam" icon="shield" color="warning" label={t('Check a message')} hint={t('Is it a scam?')} onPress={() => go('/sight/scam')} />
        <SightTile id="laptop" icon="laptop" label={t('My laptop')} hint={t('Control your laptop and share the clipboard')} onPress={() => go('/laptop')} />
        <SightTile id="people" icon="user" color="moon" label={t('My people')} hint={t('Who Kin calls for help, and the phone line')} onPress={() => go('/sight/people')} />
        {volunteer?.phone || volunteer?.link ? (
          <SightTile id="volunteer" icon="phone" color="success" label={t('Talk to a volunteer')} hint={t('A real person who can see')} onPress={() => Linking.openURL(volunteer.link ?? `tel:${volunteer.phone}`).catch(() => {})} />
        ) : null}
        <SightTile id="chat" icon="chat" label={t('Everyday Kin')} hint={t('Chat, email and messages')} onPress={() => go('/(tabs)/chat')} />
        <SightTile id="settings" icon="sliders" label={t('Settings')} onPress={() => go('/sight/settings')} />
      </View>
    </Screen>
  );
}
