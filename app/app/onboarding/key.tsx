import { useState } from 'react';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useT } from '@/i18n';
import { checkKey, looksLikeKey, saveKey, type KeyCheck } from '@/lib/keys';
import { Button, Card, Input, Pill, Steps } from '@/ui/kit';
import { Onboard } from '@/ui/Onboard';
import { Text } from '@/ui/Text';

export default function Key() {
  const t = useT();
  const [key, setKey] = useState('');
  const [state, setState] = useState<KeyCheck | 'checking' | null>(null);

  const check = async () => {
    setState('checking');
    const r = await checkKey(key);
    setState(r);
    if (r === 'ok' || r === 'offline') await saveKey(key);
  };

  return (
    <Onboard
      step={3}
      title={t('keyTitle')}
      body={t('keyBody')}
      footer={
        <>
          {state === 'ok' || state === 'offline' ? (
            <Button label={t('next')} onPress={() => router.push('/onboarding/permissions')} />
          ) : (
            <Button label={state === 'checking' ? t('keyChecking') : t('keyCheck')} disabled={!looksLikeKey(key) || state === 'checking'} onPress={check} />
          )}
          <Button v="ghost" label={t('keySkip')} onPress={() => router.push('/onboarding/permissions')} />
        </>
      }
    >
      <Input
        value={key}
        onChangeText={(v) => {
          setKey(v);
          setState(null);
        }}
        placeholder="sk-ant-…"
        icon="key"
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
      />
      <Button
        v="secondary"
        icon="download"
        label={t('keyPaste')}
        onPress={async () => {
          setKey((await Clipboard.getStringAsync()).trim());
          setState(null);
        }}
      />
      {state === 'ok' ? <Pill label={t('keyOk')} color="success" /> : null}
      {state === 'invalid' || state === 'error' ? <Pill label={t('keyBad')} color="danger" /> : null}
      {state === 'offline' ? <Pill label={t('keyOffline')} color="warning" /> : null}
      <Card style={{ gap: 8 }} tint="moon">
        <Text v="titleS">{t('keyHow')}</Text>
        <Steps items={[t('Open console.anthropic.com and sign in'), t('Go to API keys and create a key'), t('Copy it and paste it here')]} />
        <Button v="ghost" label="console.anthropic.com" onPress={() => WebBrowser.openBrowserAsync('https://console.anthropic.com/settings/keys')} />
      </Card>
    </Onboard>
  );
}
