import { useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSettings, type SightPrefs } from '@/state/settings';
import { KinOverlay } from '../../modules/kin-overlay';
import { buzz, rhythmMatches, speak, speakAndWait, useSight } from '@/lib/sight';
import { faceCheck } from '@/lib/faceCheck';
import { canRecord, enrolClip, ENROL_LINES, finishEnrol, forgetVoice } from '@/lib/voiceprint';
import { Button, Card, Header, Label, Row, Screen, Seg } from '@/ui/sight/kit';
import { RhythmPad } from '@/ui/RhythmPad';
import { Text } from '@/ui/sight/kit';
import { tryNaija } from '@/lib/naija';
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
  const status = useSight((x) => x.status);
  const profile = useSight((x) => x.profile);
  const userName = useSettings((x) => x.userName);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState('');

  const rate = useSettings((x) => x.speechRate);
  /** Tries the voice first, so nobody is left with a Kin that can't speak. */
  const pickVoice = async (v: 'app' | 'yo' | 'ig' | 'ha') => {
    if (v === 'app') return put({ naija: null }), speak(t('Okay, my normal voice.'));
    const problem = await tryNaija(v);
    if (problem) return speak(problem);
    put({ naija: v });
  };

  const learnVoice = async () => {
    setVoiceBusy(true);
    try {
      await speakAndWait("I'll learn your voice. Say each sentence after the beep, in your normal voice, somewhere quiet.");
      let saved = false;
      for (let i = 0; i < ENROL_LINES.length && !saved; i++) {
        const line = ENROL_LINES[i].replace('{name}', userName || 'me');
        setVoiceMsg(line);
        await speakAndWait(`Say: ${line}`);
        buzz('tap');
        const r = await enrolClip(5, i === 0);
        setVoiceMsg(`${Math.round(r.percent)}%`);
        saved = r.saved;
      }
      if (!saved) saved = (await finishEnrol()).saved;
      await useSight.getState().load();
      const end = saved ? 'Done. I know your voice now. You can use it to send money.' : "I need a little more. Let's try again later, somewhere quiet.";
      setVoiceMsg(end);
      speak(end);
    } catch {
      setVoiceMsg("I couldn't use the microphone. Please allow it and try again.");
      speak("I couldn't use the microphone. Please allow it and try again.");
    } finally {
      setVoiceBusy(false);
    }
  };

  return (
    <Screen>
      <Header title={t('Kin Sight settings')} />
      <Label>{t('Talking')}</Label>
      <Row icon="volume" title={t('Kin speaks everything')} value={sight.speakAll} onToggle={(v) => (put({ speakAll: v }), say(v, 'Speaking'))} />
      {KinOverlay ? <Row icon="mic" title={t('“Hey Kin”')} sub={t('Call me even when the phone is locked')} right="chev" onPress={() => router.push('/voice/wake')} /> : null}
      <Row icon="apps" title={t('Read the fox panel choices out loud')} value={sight.speakPanel} onToggle={(v) => (put({ speakPanel: v }), say(v, 'Reading the panel'))} />
      <Row icon="finger" title={t('Touch once to hear, twice to open')} sub={t('Turn off if you can see the buttons')} value={sight.touchTwice !== false} onToggle={(v) => (put({ touchTwice: v }), say(v, 'Touch twice'))} />
      <Text color="textSecondary">{t('How fast Kin talks')}</Text>
      <Seg options={['slow', 'normal', 'fast'] as const} value={rate} labels={{ slow: t('Slow'), normal: t('Normal'), fast: t('Fast') }} onChange={(v) => (set({ speechRate: v }), speak(t('This is how fast I will talk.')))} />
      <Text color="textSecondary">{t('Kin’s voice')}</Text>
      <Seg options={['app', 'yo', 'ig', 'ha'] as const} value={sight.naija ?? 'app'} labels={{ app: t('My language'), yo: 'Yorùbá', ig: 'Igbo', ha: 'Hausa' }} onChange={pickVoice} />
      <Label>{t('Safety')}</Label>
      <Row icon="phone" iconColor="danger" title={t('Call my first person after an SOS')} value={sight.sosCall !== false} onToggle={(v) => (put({ sosCall: v }), say(v, 'Calling after SOS'))} />
      <Row icon="alert" title={t('Watch for a fall')} sub={t('If you fall and do not answer, Kin tells your people')} value={sight.fallDetect} onToggle={(v) => (put({ fallDetect: v }), say(v, 'Fall alert'))} />
      <Row icon="sos" iconColor="danger" title={t('Shake three times for SOS')} value={sight.shakeSos} onToggle={(v) => (put({ shakeSos: v }), say(v, 'Shake for SOS'))} />
      {KinOverlay?.isFullBuild() ? (
        <Row
          icon="volume"
          iconColor="danger"
          title={t('Volume down five times for SOS')}
          sub={KinOverlay.isAccessibilityOn() ? t('Works even with the screen locked') : t("Turn on Kin's helper in Accessibility settings first")}
          value={sight.volumeSos}
          onToggle={(v) => {
            put({ volumeSos: v });
            say(v, 'Volume SOS');
            if (v && !KinOverlay?.isAccessibilityOn()) KinOverlay?.openAccessibilitySettings();
          }}
        />
      ) : null}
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

      {status?.voiceprint && canRecord() ? (
        <>
          <Label>{t('My voice')}</Label>
          <Text color="textSecondary">{t('Kin learns your voice so you can prove it is you by talking. Only a voice pattern is kept, never the recordings.')}</Text>
          {voiceMsg ? <Text v="titleM">{voiceMsg}</Text> : null}
          <View style={{ gap: 10, marginTop: 10 }}>
            <Button v="secondary" icon="mic" disabled={voiceBusy} label={profile?.hasVoice ? t('Learn my voice again') : t('Learn my voice')} onPress={learnVoice} />
            {profile?.hasVoice ? <Button v="ghost" label={t('Forget my voice')} onPress={() => forgetVoice().then(() => useSight.getState().load()).then(() => speak('Your voice is forgotten.'))} /> : null}
          </View>
        </>
      ) : null}

      {status?.face ? (
        <>
          <Label>{t('My face')}</Label>
          <Text color="textSecondary">{t('Before money moves, Kin checks your face with Smile ID. Set it up now so sending is quick later.')}</Text>
          <View style={{ marginTop: 10 }}>
            <Button
              v="secondary"
              icon="eye"
              label={profile?.hasFace ? t('Test my face check') : t('Set up my face check')}
              onPress={async () => {
                const job = await faceCheck(profile?.hasFace ? 'test it' : 'set it up');
                await useSight.getState().load();
                speak(job ? 'Your face check works.' : "The face check didn't finish. You can try again any time.");
              }}
            />
          </View>
        </>
      ) : null}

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
