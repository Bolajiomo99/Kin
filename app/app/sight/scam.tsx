import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { sightApi, speak } from '@/lib/sight';
import { useListen } from '@/lib/listen';
import { Button, Header, Input, Screen } from '@/ui/sight/kit';
import { SightAnswer } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Is this message a scam? Paste it, read it out, or copy it from WhatsApp or SMS first.

export default function Scam() {
  const t = useT();
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);

  const check = async (msg: string) => {
    if (!msg.trim()) return;
    setBusy(true);
    try {
      const r = await sightApi.scam(msg);
      setAnswer(r.speech);
      speak(r.speech);
    } catch {
      setAnswer("I couldn't check it. Try again.");
      speak("I couldn't check it. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const listen = useListen((said) => {
    setText(said);
    check(said);
  });

  return (
    <Screen>
      <Header title={t('Check a message')} />
      <View style={{ gap: 12 }}>
        <Button
          icon="copy"
          label={t('Check what I copied')}
          onPress={async () => {
            const c = (await Clipboard.getStringAsync().catch(() => '')) ?? '';
            if (!c.trim()) return speak('Nothing is copied. Copy the message first, then come back.');
            setText(c);
            check(c);
          }}
        />
        <Button v="secondary" icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Read the message to Kin')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />
        <Input label={t('Or paste it here')} value={text} onChangeText={setText} multiline icon="message" />
        <Button v="secondary" icon="shield" label={t('Check it')} disabled={!text.trim() || busy} onPress={() => check(text)} />
        {busy ? <ActivityIndicator /> : <SightAnswer text={answer} />}
      </View>
    </Screen>
  );
}
