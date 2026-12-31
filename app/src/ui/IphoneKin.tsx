import { useState } from 'react';
import { Linking } from 'react-native';
import { setIsland } from '@/lib/iphone';
import { useSettings } from '@/state/settings';
import { Button, Card, Header, Label, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

// iPhone: how to reach Kin without opening the app. Apple doesn't let apps float over others or
// listen for their own name, so Siri, the widget and the Dynamic Island do those jobs.

export function IphoneKin() {
  const t = useT();
  const { island, set } = useSettings();
  const [blocked, setBlocked] = useState(false);

  const toggle = (on: boolean) => {
    const r = setIsland(on);
    setBlocked(r === 'blocked');
    set({ island: r === 'on' });
  };

  return (
    <Screen>
      <Header title={t('Kin outside the app')} />
      <Text color="textSecondary">{t("iPhones don't let any app float over others or listen for its own name. These do the same jobs.")}</Text>

      <Label>{t('CALL ME WITH SIRI')}</Label>
      <Card style={{ gap: 4 }}>
        <Row icon="mic" iconColor="gold" title={t('"Hey Siri, talk to Kin"')} sub={t('Opens me, already listening')} />
        <Row icon="sparkles" iconColor="lav" title={t('"Hey Siri, Kin helper"')} sub={t('Translate, explain or answer what you copied')} />
        <Row icon="eye" iconColor="sky" title={t('"Hey Siri, Kin read this"')} sub={t('Reads what the camera sees')} />
        <Row icon="wallet" iconColor="mint" title={t('"Hey Siri, Kin check this money"')} sub={t('Says which notes you are holding')} />
        <Row icon="sos" iconColor="danger" title={t('"Hey Siri, Kin SOS"')} sub={t('Tells your people where you are')} />
      </Card>

      <Label>{t('JUST SAY "HEY KIN"')}</Label>
      <Card style={{ gap: 8 }}>
        <Text v="bodyS">{t('On iOS 18 or newer: open Settings, Accessibility, Vocal Shortcuts, then Set Up. Pick "Talk to Kin", and teach your iPhone the words "Hey Kin".')}</Text>
        <Text v="bodyS">{t('You can also put "Talk to Kin" on the Action button, or on Back Tap in Settings, Accessibility, Touch.')}</Text>
        <Button v="secondary" label={t('Open the Shortcuts app')} onPress={() => Linking.openURL('shortcuts://').catch(() => {})} />
      </Card>

      <Label>{t('KEEP ME ON SCREEN')}</Label>
      <Card style={{ gap: 4 }}>
        <Row icon="moon" iconColor="lav" title={t('Sit in the Dynamic Island')} sub={t('I stay at the top and on the Lock Screen while you use other apps. Tap me to talk.')} value={island} onToggle={toggle} />
        <Row icon="home" iconColor="peach" title={t('Add me to your Home Screen')} sub={t('Hold an empty spot, tap Edit, Add Widget, then look for Kin.')} />
      </Card>
      {blocked ? (
        <Card tint="warning" style={{ gap: 8 }}>
          <Text v="bodyS">{t('Your iPhone has Live Activities switched off for Kin. Turn them on in Settings, then try again.')}</Text>
          <Button v="secondary" label={t('Open setting')} onPress={() => Linking.openSettings()} />
        </Card>
      ) : null}
    </Screen>
  );
}
