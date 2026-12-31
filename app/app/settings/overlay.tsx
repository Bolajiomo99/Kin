import { useCallback, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { KinOverlay } from '../../modules/kin-overlay';
import { useSettings, type Sensitivity } from '@/state/settings';
import { Button, Card, Header, Label, Pill, Row, Screen, Seg } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';
import { IphoneKin } from '@/ui/IphoneKin';

export default function OverlaySettings() {
  return Platform.OS === 'ios' ? <IphoneKin /> : <FloatingKin />;
}

function FloatingKin() {
  const t = useT();
  const { overlay, wake, set } = useSettings();
  const [canDraw, setCanDraw] = useState(true);
  const [batteryFree, setBatteryFree] = useState(true);
  const o = (p: Partial<typeof overlay>) => set({ overlay: { ...overlay, ...p } });
  const w = (p: Partial<typeof wake>) => set({ wake: { ...wake, ...p } });

  useFocusEffect(
    useCallback(() => {
      const check = () => {
        setCanDraw(KinOverlay?.canDrawOverlays() ?? false);
        setBatteryFree(KinOverlay?.isBatteryFree?.() ?? true);
      };
      check();
      const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
      return () => sub.remove();
    }, []),
  );

  return (
    <Screen>
      <Header title={t('Floating Kin')} />
      {!KinOverlay ? (
        <Card tint="warning">
          <Text v="bodyS">{t('Floating Kin and "Hey Kin" need the installed app (they don\'t run in Expo Go).')}</Text>
        </Card>
      ) : !canDraw ? (
        <Card tint="moon" style={{ gap: 8 }}>
          <Text v="titleS">{t('Let me float over your apps')}</Text>
          <Text v="bodyS" color="textSecondary">
            {t('Android asks you to allow "Display over other apps" for Kin.')}
          </Text>
          <Button label={t('Open setting')} onPress={() => KinOverlay?.openOverlaySettings()} />
        </Card>
      ) : null}
      <Card style={{ gap: 4 }}>
        <Row icon="apps" title={t('Float on screen')} sub={t('Drag me anywhere. Tap me for the helper panel: act, draft, translate, send to laptop and more. Hold me to talk.')} value={overlay.enabled} onToggle={(v) => o({ enabled: v })} />
        <Row icon="sparkles" title={t('Wander around')} sub={t('Kin moves a little when idle')} value={overlay.wander} onToggle={(v) => o({ wander: v })} />
        <Row icon="eye" title={t('Hide during videos and games')} value={overlay.hideFullscreen} onToggle={(v) => o({ hideFullscreen: v })} />
      </Card>
      <Label>{t('SIZE')}</Label>
      <Seg options={['tiny', 'small', 'big'] as const} value={overlay.size} onChange={(v) => o({ size: v })} labels={{ tiny: t('Tiny'), small: t('Small'), big: t('Big') }} />
      <Label>{t('WHEN YOU MOVE ME')}</Label>
      <Seg options={['free', 'side'] as const} value={overlay.edge} onChange={(v) => o({ edge: v })} labels={{ free: t('Where I drop it'), side: t('Nearest side') }} />

      <Header title='"Hey Kin"' back={false} />
      <Text color="textSecondary">{t('Say "{phrase}" and I\'ll answer, even with the screen off. Listening happens on your phone; nothing is sent until you\'ve said my name.', { phrase: wake.phrase })}</Text>
      <Card style={{ gap: 4 }}>
        <Row icon="mic" title={t('Answer to "{phrase}"', { phrase: wake.phrase })} value={wake.enabled} onToggle={(v) => w({ enabled: v })} />
        <Row icon="lock" title={t('Works when the phone is locked')} sub={t('Personal things still need your PIN or fingerprint')} value={wake.screenOff} onToggle={(v) => w({ screenOff: v })} />
        <Row icon="volume" title={t('Little chime when I hear you')} value={wake.chime} onToggle={(v) => w({ chime: v })} />
        <Row icon="zap" title={t('Pause when battery is low')} value={wake.pauseLowBattery} onToggle={(v) => w({ pauseLowBattery: v })} />
      </Card>
      {wake.enabled ? <Button v="secondary" label={t('Check “Hey Kin” works when locked')} onPress={() => router.push('/voice/wake')} /> : null}
      <Label>{t('HOW EASILY I WAKE UP')}</Label>
      <Seg<Sensitivity> options={['calm', 'normal', 'eager']} value={wake.sensitivity} onChange={(v) => w({ sensitivity: v })} labels={{ calm: t('Fewer mistakes'), normal: t('Normal'), eager: t('Hears more') }} />
      {wake.enabled && wake.screenOff && !batteryFree ? (
        <Card tint="warning" style={{ gap: 4 }}>
          <Row icon="zap" title={t('Let me keep listening')} sub={t("Your phone may stop me when it's locked to save battery. Tap, find Kin, and choose Don't optimise or Unrestricted.")} right="chev" onPress={() => KinOverlay?.openBatterySettings()} />
        </Card>
      ) : null}
      {wake.enabled && !canDraw ? (
        <Text v="bodyS" color="textSecondary">{t('Tip: turn on "Float on screen" too, so I can open straight away when you call me.')}</Text>
      ) : null}
      {wake.enabled ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Pill label={t("A small notification shows while I'm listening. Android needs it.")} color="moon" />
        </View>
      ) : null}
    </Screen>
  );
}
