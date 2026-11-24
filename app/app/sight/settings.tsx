import { useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSettings, type SightPrefs } from '@/state/settings';
import { rhythmMatches, speak } from '@/lib/sight';
import { Button, Card, Header, Label, Row, Screen, Seg } from '@/ui/kit';
import { RhythmPad } from '@/ui/RhythmPad';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

// Kin Sight settings: talking, fall and shake alerts, the secret tap rhythm, and switching
// back to everyday Kin.

const WAITS = ['10', '20', '30', '60'] as const;

export default function SightSettings() {
  const t = useT();
  const sight = useSettings((s) => s.sight);
  const set = useSettings((s) => s.set);
  const mode = useSettings((s) => s.mode);
  const [rhythmStep, setRhythmStep] = useState<'off' | 'first' | 'again'>('off');
  const first = useRef<number[]>([]);
  const put = (p: Partial<SightPrefs>) => set({ sight: { ...useSettings.getState().sight, ...p } });
  const say = (on: boolean, what: string) => speak(`${what} ${on ? 'on' : 'off'}.`);

  return (
    <Screen>
      <Header title={t('Kin Sight settings')} />
      <Label>{t('Talking')}</Label>
      <Row icon="volume" title={t('Kin speaks everything')} value={sight.speakAll} onToggle={(v) => (put({ speakAll: v }), say(v, 'Speaking'))} />
      <Row icon="apps" title={t('Read the fox panel choices out loud')} value={sight.speakPanel} onToggle={(v) => (put({ speakPanel: v }), say(v, 'Reading the panel'))} />
      <Label>{t('Safety')}</Label>
      <Row icon="alert" title={t('Watch for a fall')} sub={t('If you fall and do not answer, Kin tells your people')} value={sight.fallDetect} onToggle={(v) => (put({ fallDetect: v }), say(v, 'Fall alert'))} />
      <Row icon="sos" iconColor="danger" title={t('Shake three times for SOS')} value={sight.shakeSos} onToggle={(v) => (put({ shakeSos: v }), say(v, 'Shake for SOS'))} />
      <Text color="textSecondary" style={{ marginTop: 8 }}>
        {t('Seconds Kin waits before sending help')}
      </Text>
      <Seg options={WAITS} value={String(sight.sosCountdown) as (typeof WAITS)[number]} onChange={(v) => (put({ sosCountdown: Number(v) }), speak(`${v} seconds.`))} />
      <Label>{t('Which hand holds the phone')}</Label>
      <Seg options={['left', 'right'] as const} value={sight.hand} labels={{ left: t('Left'), right: t('Right') }} onChange={(v) => put({ hand: v })} />

      <Label>{t('Secret tap rhythm')}</Label>
      <Text color="textSecondary">{t('If your phone has no fingerprint, tap a secret rhythm to prove it is you before money moves. Nobody near you can hear it.')}</Text>
      <View style={{ marginTop: 10, gap: 10 }}>
        {rhythmStep === 'off' ? (
          <>
            <Button
              v="secondary"
              icon="lock"
              label={sight.rhythm ? t('Change my rhythm') : t('Set my rhythm')}
              onPress={() => {
                setRhythmStep('first');
                speak('Tap your secret rhythm on the big pad, at least four taps. Then tap Done.');
              }}
            />
            {sight.rhythm ? <Button v="ghost" label={t('Remove my rhythm')} onPress={() => (put({ rhythm: null }), speak('Rhythm removed.'))} /> : null}
          </>
        ) : (
          <RhythmPad
            label={rhythmStep === 'first' ? t('Tap your new rhythm') : t('Tap it once more')}
            onDone={(gaps) => {
              if (rhythmStep === 'first') {
                if (gaps.length < 3) return speak('Please use at least four taps.');
                first.current = gaps;
                setRhythmStep('again');
                return speak('Now tap the same rhythm again.');
              }
              if (rhythmMatches(first.current, gaps)) {
                put({ rhythm: first.current });
                setRhythmStep('off');
                speak('Saved. Remember your rhythm.');
              } else {
                setRhythmStep('first');
                speak("They didn't match. Let's start again.");
              }
            }}
          />
        )}
      </View>

      <View style={{ height: 24 }} />
      {mode === 'sight' ? (
        <Card>
          <Text v="titleM">{t('Switch to everyday Kin')}</Text>
          <Text color="textSecondary">{t('Smaller screens with the fox, chat, tasks and games. You can come back any time from Settings.')}</Text>
          <View style={{ height: 10 }} />
          <Button
            v="secondary"
            label={t('Switch to Kin')}
            onPress={() => {
              set({ mode: 'kin' });
              router.replace('/(tabs)');
            }}
          />
        </Card>
      ) : (
        <Card>
          <Text v="titleM">{t('Turn on Kin Sight')}</Text>
          <Text color="textSecondary">{t('Big talking buttons, the camera reads for you, money checks, walking help and SOS.')}</Text>
          <View style={{ height: 10 }} />
          <Button
            label={t('Turn on Kin Sight')}
            icon="eye"
            onPress={() => {
              set({ mode: 'sight', sight: { ...useSettings.getState().sight, speakAll: true } });
              router.replace('/sight');
            }}
          />
        </Card>
      )}
      <View style={{ height: 8 }} />
      <Button v="ghost" label={t('More settings')} onPress={() => router.push('/settings')} />
    </Screen>
  );
}
