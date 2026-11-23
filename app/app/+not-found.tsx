import { router } from 'expo-router';
import { View } from 'react-native';
import { Pet } from '@/pet/Pet';
import { Bubble, Button, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

export default function NotFound() {
  const t = useT();
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 16, paddingTop: 80 }}>
        <Bubble text={t("Hmm, I sniffed everywhere but this page isn't here.")} />
        <Pet stage="young" size={200} mood="thinking" />
        <Text v="titleM">{t('Lost in the woods')}</Text>
        <View style={{ alignSelf: 'stretch' }}>
          <Button label={t('Back to the den')} onPress={() => router.replace('/')} />
        </View>
      </View>
    </Screen>
  );
}
