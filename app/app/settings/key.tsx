import { useEffect, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { checkKey, clearKey, getKey, looksLikeKey, maskKey, saveKey, type KeyCheck } from '@/lib/keys';
import { Button, Card, Header, Input, Pill, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

export default function KeySettings() {
  const t = useT();
  const [current, setCurrent] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [state, setState] = useState<KeyCheck | 'checking' | null>(null);

  useEffect(() => {
    getKey().then(setCurrent);
  }, []);

  return (
    <Screen>
      <Header title={t('Claude key')} />
      <Text color="textSecondary">{t("Kin thinks using your own Claude API key. It is locked in this phone's secure storage and only ever sent to Anthropic.")}</Text>
      <Card style={{ gap: 8 }}>
        <Text v="label" color="textSecondary">
          {t('CURRENT KEY')}
        </Text>
        <Text v="titleS">{current ? maskKey(current) : t('No key yet')}</Text>
        {current ? (
          <Button
            v="secondary"
            label={t('Test it')}
            onPress={async () => {
              setState('checking');
              setState(await checkKey(current));
            }}
          />
        ) : null}
      </Card>
      <Input label={t('New key')} value={key} onChangeText={(v) => (setKey(v), setState(null))} placeholder={t('sk-ant-…')} icon="key" autoCapitalize="none" autoCorrect={false} secureTextEntry />
      <Button v="ghost" label={t('Paste')} onPress={async () => setKey((await Clipboard.getStringAsync()).trim())} />
      {state === 'checking' ? <Pill label={t('Checking…')} color="moon" /> : null}
      {state === 'ok' ? <Pill label={t('Key works')} color="success" /> : null}
      {state === 'invalid' || state === 'error' ? <Pill label={t("That key didn't work")} color="danger" /> : null}
      {state === 'offline' ? <Pill label={t("Offline, couldn't check")} color="warning" /> : null}
      <Button
        label={t('Save new key')}
        disabled={!looksLikeKey(key)}
        onPress={async () => {
          setState('checking');
          const r = await checkKey(key);
          setState(r);
          if (r === 'ok' || r === 'offline') {
            await saveKey(key);
            setCurrent(key.trim());
            setKey('');
          }
        }}
      />
      <Button v="ghost" label={t('Get a key at console.anthropic.com')} onPress={() => WebBrowser.openBrowserAsync('https://console.anthropic.com/settings/keys')} />
      {current ? (
        <Button
          v="danger"
          icon="trash"
          label={t('Remove key from this phone')}
          onPress={async () => {
            await clearKey();
            setCurrent(null);
          }}
        />
      ) : null}
    </Screen>
  );
}
