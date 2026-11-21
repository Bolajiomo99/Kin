import { View } from 'react-native';
import { Pet } from '@/pet/Pet';
import { Bubble, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useSettings } from '@/state/settings';

export default function Den() {
  const kinName = useSettings((s) => s.kinName) || 'Kin';
  return (
    <Screen>
      <Text v="titleL">{kinName}</Text>
      <View style={{ alignItems: 'center', gap: 16, paddingTop: 24 }}>
        <Bubble text="Hi! I'm right here with you." />
        <Pet stage="young" size={260} />
      </View>
    </Screen>
  );
}
