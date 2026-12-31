import { useEffect } from 'react';
import { AccessibilityInfo, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Pet } from '@/pet/Pet';
import { GardenScene } from '@/pet/art';
import { skyAt } from '@/pet/garden';
import { useT } from '@/i18n';
import { hushOnLeave, say } from '@/lib/voice';
import { useSettings } from '@/state/settings';
import { Bubble, Button, Card, Dots, Screen } from '@/ui/kit';
import { SkyClock } from '@/ui/ClockStrip';
import { Text } from '@/ui/Text';
import { ONBOARD_STEPS } from '@/ui/Onboard';

export default function Welcome() {
  const t = useT();
  const sight = () => {
    useSettings.getState().set({ mode: 'sight', sight: { ...useSettings.getState().sight, speakAll: true } });
    router.push('/onboarding/sight');
  };

  // Someone who can't see this screen still has to be able to start alone.
  useEffect(() => {
    let gone = false;
    const id = setTimeout(async () => {
      const reader = await AccessibilityInfo.isScreenReaderEnabled().catch(() => false);
      if (!gone) say(reader ? t('Hi, I am Kin. If you are blind or cannot see well, choose Kin Sight on this screen.') : t('Hi, I am Kin. If you are blind or cannot see the screen well, press and hold the middle of the screen, and I will do the rest with you by voice.'));
    }, 700);
    return () => {
      gone = true;
      clearTimeout(id);
      hushOnLeave();
    };
  }, [t]);

  const sky = skyAt(new Date().getHours());
  return (
    <Screen
      bg={<GardenScene sky={sky} />}
      footer={
        <>
          <Dots count={ONBOARD_STEPS} active={0} />
          <Button label={t('begin')} onPress={() => router.push('/onboarding/mode')} />
          <Button v="secondary" label={t('I can’t see well: Kin Sight')} onPress={sight} />
          <Button v="secondary" label={t('haveAccount')} onPress={() => router.push('/account/sign-in')} />
        </>
      }
    >
      <Pressable accessible={false} onLongPress={sight} delayLongPress={600} style={{ flex: 1, minHeight: 420, alignItems: 'center', gap: 18, paddingTop: 40 }}>
        <Bubble text={t('Psst… something is moving in this egg!')} tail="none" />
        <Pet stage="egg" size={240} />
        <Card style={{ gap: 6 }}>
          <Text v="display" center>
            {t('welcomeTitle')}
          </Text>
          <Text v="body" color="soft" center>
            {t('welcomeBody')}
          </Text>
        </Card>
        <SkyClock sky={sky} />
      </Pressable>
    </Screen>
  );
}
