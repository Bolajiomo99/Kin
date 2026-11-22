import { router } from 'expo-router';
import { View } from 'react-native';
import { Pet } from '@/pet/Pet';
import { Bubble, Button, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';

export default function NotFound() {
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 16, paddingTop: 80 }}>
        <Bubble text="Hmm, I sniffed everywhere but this page isn't here." />
        <Pet stage="young" size={200} mood="thinking" />
        <Text v="titleM">Lost in the woods</Text>
        <View style={{ alignSelf: 'stretch' }}>
          <Button label="Back to the den" onPress={() => router.replace('/')} />
        </View>
      </View>
    </Screen>
  );
}
