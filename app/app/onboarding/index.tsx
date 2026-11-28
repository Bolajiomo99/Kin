import { View } from 'react-native';
import { router } from 'expo-router';
import { Pet } from '@/pet/Pet';
import { GardenScene } from '@/pet/art';
import { skyAt } from '@/pet/garden';
import { useT } from '@/i18n';
import { Bubble, Button, Dots, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { ONBOARD_STEPS } from '@/ui/Onboard';

export default function Welcome() {
  const t = useT();
  return (
    <Screen
      bg={<GardenScene sky={skyAt(new Date().getHours())} />}
      footer={
        <>
          <Dots count={ONBOARD_STEPS} active={0} />
          <Button label={t('begin')} onPress={() => router.push('/onboarding/mode')} />
          <Button v="ghost" label={t('haveAccount')} onPress={() => router.push('/account/sign-in')} />
        </>
      }
    >
      <View style={{ alignItems: 'center', gap: 18, paddingTop: 40 }}>
        <Bubble text={t('Psst… something is moving in this egg!')} tail="none" />
        <Pet stage="egg" size={240} />
        <Text v="display" center>
          {t('welcomeTitle')}
        </Text>
        <Text v="body" color="soft" center>
          {t('welcomeBody')}
        </Text>
      </View>
    </Screen>
  );
}
