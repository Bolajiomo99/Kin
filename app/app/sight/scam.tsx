import { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { buzz, leaving, useTell } from '@/lib/sight';
import { checkScam } from '@/lib/scamPure';
import { useListen } from '@/lib/listen';
import { Button, Header, Input, Screen, SightAnswer, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Is this message a scam? Copy it from WhatsApp or SMS, read it out, or type it.
// Kin checks it on the phone, so it works offline and nobody else sees the message.

export default function Scam() {
  const t = useT();
  const params = useLocalSearchParams<{ text?: string }>();
  const [text, setText] = useState('');
  const [answer, tell] = useTell();

  const check = (msg: string) => {
    if (!msg.trim()) return tell(t('There is no message to check yet.'));
    setText(msg);
    const r = checkScam(msg);
    buzz(r.risk === 'low' ? 'ok' : 'warn');
    tell(r.speech);
  };

  const ran = useRef(false);
  useEffect(() => {
    if (!ran.current) {
      ran.current = true;
      if (params.text) check(params.text);
      else tell(t('Copy the message first, then touch Check what I copied. Or tap the button at the bottom and read it to me.'));
    }
    return leaving;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const listen = useListen(check);

  return (
    <Screen footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Read the message to Kin')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header title={t('Check a message')} />
      <SightAnswer text={answer} />
      <Button
        icon="copy"
        label={t('Check what I copied')}
        onPress={async () => {
          const c = (await Clipboard.getStringAsync().catch(() => '')) ?? '';
          if (!c.trim()) return tell(t('Nothing is copied. Copy the message first, then come back.'));
          check(c);
        }}
      />
      <Input label={t('Or type it here')} value={text} onChangeText={setText} multiline icon="chat" />
      <Button v="secondary" icon="shield" label={t('Check it')} disabled={!text.trim()} onPress={() => check(text)} />
      <Text v="bodyS" color="muted">{t('Checked on this phone. The message is not sent anywhere.')}</Text>
    </Screen>
  );
}
