import { useState } from 'react';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { KinOverlay } from '../../modules/kin-overlay';
import { Pet } from '@/pet/Pet';
import { useStage } from '@/state/pet';
import { Button, Header, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { Platform, View } from 'react-native';
import { UpdateOffer } from '@/ui/UpdateCard';
import { buildNumber, checkForUpdates, quietUpdateReady, switchNow, updatedOn } from '@/lib/update';
import { useT } from '@/i18n';

export default function About() {
  const t = useT();
  const stage = useStage();
  const full = KinOverlay?.isFullBuild() ?? false;
  const [state, setState] = useState<'idle' | 'checking' | 'latest' | 'ready' | 'offline'>(quietUpdateReady() ? 'ready' : 'idle');
  const updated = updatedOn();
  const check = async () => {
    setState('checking');
    const ok = await checkForUpdates(true);
    setState(quietUpdateReady() ? 'ready' : ok ? 'latest' : 'offline');
  };
  return (
    <Screen>
      <Header title={t('About Kin')} />
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Pet stage={stage} size={160} />
        <Text v="titleL">{t('Kin')}</Text>
        <Text color="textSecondary">
          {t('Version {v}', { v: `${Constants.expoConfig?.version ?? '1.0.0'} (${buildNumber()})` })} · {Platform.OS === 'ios' ? t('iPhone version') : full ? t('Full version') : t('Play Store version')}
        </Text>
        <Text v="bodyS" color="textSecondary" center>
          {updated ? t('Kin last updated itself on {date}.', { date: updated.toLocaleDateString() }) : t('Kin updates itself. There is nothing for you to do.')}
        </Text>
        <Text v="bodyS" color="textSecondary" center>
          {t('Made with love by Bolaji. Kin thinks with Claude by Anthropic, using your own key.')}
        </Text>
      </View>
      <UpdateOffer />
      {state === 'ready' ? (
        <Button icon="sparkles" label={t('Restart Kin to finish updating')} onPress={() => switchNow().catch(() => setState('offline'))} />
      ) : (
        <Button
          v="secondary"
          disabled={state === 'checking'}
          label={state === 'checking' ? t('Checking…') : state === 'latest' ? t('Check done. You have the newest Kin.') : state === 'offline' ? t("That didn't work. Check your internet and try again.") : t('Check for updates')}
          onPress={check}
        />
      )}
      <Button v="secondary" label={t('Help and support')} onPress={() => WebBrowser.openBrowserAsync('https://kinmi.me/support')} />
      <Button v="ghost" label={t('Terms')} onPress={() => WebBrowser.openBrowserAsync('https://kinmi.me/terms')} />
      <Button v="ghost" label={t('Privacy')} onPress={() => WebBrowser.openBrowserAsync('https://kinmi.me/privacy')} />
      <Text v="label" color="textSecondary" center>
        {t('© {year} Bolaji. All rights reserved.', { year: new Date().getFullYear() })}
      </Text>
    </Screen>
  );
}
