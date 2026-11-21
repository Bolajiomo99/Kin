import { View } from 'react-native';
import { router } from 'expo-router';
import { Pet } from '@/pet/Pet';
import { useT } from '@/i18n';
import { Button, Dots, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { ONBOARD_STEPS } from '@/ui/Onboard';

export default function Welcome() {
  const t = useT();
  return (
    <Screen
      footer={
        <>
          <Dots count={ONBOARD_STEPS} active={0} />
          <Button label={t('begin')} onPress={() => router.push('/onboarding/name')} />
          <Button v="ghost" label={t('haveAccount')} onPress={() => router.push('/account/sign-in')} />
        </>
      }
    >
      <View style={{ alignItems: 'center', gap: 20, paddingTop: 48 }}>
        <Pet stage="egg" size={240} />
        <Text v="display" center>
          {t('welcomeTitle')}
        </Text>
        <Text v="body" color="textSecondary" center>
          {t('welcomeBody')}
        </Text>
      </View>
    </Screen>
  );
}
