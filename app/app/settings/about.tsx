import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { KinOverlay } from '../../modules/kin-overlay';
import { Pet } from '@/pet/Pet';
import { useStage } from '@/state/pet';
import { Button, Header, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { View } from 'react-native';

export default function About() {
  const stage = useStage();
  const full = KinOverlay?.isFullBuild() ?? false;
  return (
    <Screen>
      <Header title="About Kin" />
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Pet stage={stage} size={160} />
        <Text v="titleL">Kin</Text>
        <Text color="textSecondary">
          Version {Constants.expoConfig?.version ?? '1.0.0'} · {full ? 'Full version' : 'Play Store version'}
        </Text>
        <Text v="bodyS" color="textSecondary" center>
          Made with love by Bolaji. Kin thinks with Claude by Anthropic, using your own key.
        </Text>
      </View>
      <Button v="secondary" label="Help and support" onPress={() => WebBrowser.openBrowserAsync('https://kinmi.me/support')} />
      <Button v="ghost" label="Terms" onPress={() => WebBrowser.openBrowserAsync('https://kinmi.me/terms')} />
      <Button v="ghost" label="Privacy" onPress={() => WebBrowser.openBrowserAsync('https://kinmi.me/privacy')} />
      <Text v="label" color="textSecondary" center>
        © {new Date().getFullYear()} Bolaji. All rights reserved.
      </Text>
    </Screen>
  );
}
