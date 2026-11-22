import { useCallback, useState } from 'react';
import { AppState, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { KinOverlay } from '../../modules/kin-overlay';
import { useSettings, type Sensitivity } from '@/state/settings';
import { Button, Card, Header, Label, Pill, Row, Screen, Seg } from '@/ui/kit';
import { Text } from '@/ui/Text';

export default function OverlaySettings() {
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
      <Header title="Floating Kin" />
      {!KinOverlay ? (
        <Card tint="warning">
          <Text v="bodyS">Floating Kin and "Hey Kin" need the installed app (they don't run in Expo Go).</Text>
        </Card>
      ) : !canDraw ? (
        <Card tint="moon" style={{ gap: 8 }}>
          <Text v="titleS">Let me float over your apps</Text>
          <Text v="bodyS" color="textSecondary">
            Android asks you to allow "Display over other apps" for Kin.
          </Text>
          <Button label="Open setting" onPress={() => KinOverlay?.openOverlaySettings()} />
        </Card>
      ) : null}
      <Card style={{ gap: 4 }}>
        <Row icon="apps" title="Float on screen" sub="Kin sits on the edge of your screen" value={overlay.enabled} onToggle={(v) => o({ enabled: v })} />
        <Row icon="sparkles" title="Wander around" sub="Kin moves a little when idle" value={overlay.wander} onToggle={(v) => o({ wander: v })} />
        <Row icon="eye" title="Hide during videos and games" value={overlay.hideFullscreen} onToggle={(v) => o({ hideFullscreen: v })} />
      </Card>
      <Label>SIZE</Label>
      <Seg options={['tiny', 'small', 'big'] as const} value={overlay.size} onChange={(v) => o({ size: v })} labels={{ tiny: 'Tiny', small: 'Small', big: 'Big' }} />
      <Label>STICK TO</Label>
      <Seg options={['left', 'right', 'free'] as const} value={overlay.edge} onChange={(v) => o({ edge: v })} labels={{ left: 'Left', right: 'Right', free: 'Anywhere' }} />

      <Header title='"Hey Kin"' back={false} />
      <Text color="textSecondary">Say "{wake.phrase}" and I'll answer, even with the screen off. Listening happens on your phone; nothing is sent until you've said my name.</Text>
      <Card style={{ gap: 4 }}>
        <Row icon="mic" title={`Answer to "${wake.phrase}"`} value={wake.enabled} onToggle={(v) => w({ enabled: v })} />
        <Row icon="lock" title="Works when the phone is locked" sub="Personal things still need your PIN or fingerprint" value={wake.screenOff} onToggle={(v) => w({ screenOff: v })} />
        <Row icon="volume" title="Little chime when I hear you" value={wake.chime} onToggle={(v) => w({ chime: v })} />
        <Row icon="zap" title="Pause when battery is low" value={wake.pauseLowBattery} onToggle={(v) => w({ pauseLowBattery: v })} />
      </Card>
      <Label>HOW EASILY I WAKE UP</Label>
      <Seg<Sensitivity> options={['calm', 'normal', 'eager']} value={wake.sensitivity} onChange={(v) => w({ sensitivity: v })} labels={{ calm: 'Fewer mistakes', normal: 'Normal', eager: 'Hears more' }} />
      {wake.enabled && wake.screenOff && !batteryFree ? (
        <Card tint="warning" style={{ gap: 4 }}>
          <Row icon="zap" title="Let me keep listening" sub="Your phone may stop me when it's locked to save battery. Tap, find Kin, and choose Don't optimise or Unrestricted." right="chev" onPress={() => KinOverlay?.openBatterySettings()} />
        </Card>
      ) : null}
      {wake.enabled && !canDraw ? (
        <Text v="bodyS" color="textSecondary">Tip: turn on "Float on screen" too, so I can open straight away when you call me.</Text>
      ) : null}
      {wake.enabled ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Pill label="A small notification shows while I'm listening. Android needs it." color="moon" />
        </View>
      ) : null}
    </Screen>
  );
}
