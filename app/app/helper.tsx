import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { PANEL, runHelper, type HelperKind } from '@/lib/helper';
import { useLaptop } from '@/lib/laptop';
import { say } from '@/lib/voice';
import { useSettings } from '@/state/settings';
import { Button, Card, Chip, Header, Input, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

// The helper page: what the fox's panel opens when Kin can't see the screen itself.
// It uses what you copied (or what you paste or type here).

export default function Helper() {
  const t = useT();
  const sight = useSettings((s) => s.mode === 'sight');
  const laptops = useLaptop((s) => s.laptops);
  const params = useLocalSearchParams<{ do?: string }>();
  const valid = PANEL.some((p) => p.id === params.do) ? (params.do as HelperKind) : 'analyze';
  const [kind, setKind] = useState<HelperKind>(valid);
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (k: HelperKind, input: string) => {
    if (k === 'laptop_tell') return router.replace('/laptop');
    if (k === 'open' || k === 'hide') return router.replace('/');
    setBusy(true);
    try {
      const r = await runHelper(k, input);
      setAnswer(r.copied && k !== 'copy' ? `${r.text}\n\n${t('(copied, ready to paste)')}` : r.text);
      if (sight || k === 'read') say(r.text);
    } catch {
      setAnswer(t("Sorry, I couldn't do that. Try again."));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    (async () => {
      const copied = (await Clipboard.getStringAsync().catch(() => '')) ?? '';
      setText(copied);
      if (valid === 'laptop_tell') return router.replace('/laptop');
      if (copied.trim()) run(valid, copied);
      else if (sight) say(t('Copy some text first, or read it to me, then try again.'));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choices = PANEL.filter((p) => !['open', 'hide', 'laptop_tell'].includes(p.id) && (p.id !== 'laptop_send' || laptops.length));

  return (
    <Screen>
      <Header title={t('Kin helper')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {choices.map((p) => (
          <Chip key={p.id} label={t(p.label)} on={p.id === kind} onPress={() => (setKind(p.id), text.trim() && run(p.id, text))} />
        ))}
      </View>
      <Input label={t('Text to work on')} value={text} onChangeText={setText} multiline icon="file" />
      <View style={{ height: 10 }} />
      <Button label={t('Go')} disabled={!text.trim() || busy} onPress={() => run(kind, text)} />
      <View style={{ height: 14 }} />
      {busy ? <ActivityIndicator /> : null}
      {answer ? (
        <Card>
          <Text selectable>{answer}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            <Chip icon="copy" label={t('Copy')} onPress={() => Clipboard.setStringAsync(answer)} />
            <Chip icon="volume" label={t('Read aloud')} onPress={() => say(answer)} />
            {laptops.length ? <Chip icon="laptop" label={t('Send to laptop')} onPress={() => useLaptop.getState().send('clip', answer).catch(() => {})} /> : null}
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}
