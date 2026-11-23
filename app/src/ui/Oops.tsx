import { View } from 'react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import { Pet } from '@/pet/Pet';
import { Bubble, Button, Screen } from './kit';
import { Text } from './Text';
import { useT } from '@/i18n';

/** Shown if a screen crashes. Kin stays calm and offers to try again. */
export function Oops({ retry }: ErrorBoundaryProps) {
  const t = useT();
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 16, paddingTop: 80 }}>
        <Bubble text={t('Oops, I tripped over my own tail.')} />
        <Pet stage="young" size={200} mood="thinking" still />
        <Text v="titleM" center>
          {t('Something went wrong on this screen')}
        </Text>
        <View style={{ alignSelf: 'stretch' }}>
          <Button label={t('Try again')} onPress={retry} />
        </View>
      </View>
    </Screen>
  );
}
