import { useState } from 'react';
import { router } from 'expo-router';
import { linkGoogle } from '@/services/google';
import { Button, Card, Pill, Steps } from './kit';
import { Text } from './Text';
import { useT } from '@/i18n';

const msg = { cancelled: 'No worries, you can connect any time.', error: "Google didn't connect. Try again in a moment.", need_account: '', ok: '' };

export function ConnectGoogle({ what }: { what: string }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  return (
    <Card style={{ gap: 10 }}>
      <Text v="titleS">{t('Connect Google to use {what}', { what })}</Text>
      <Steps items={[t('Sign in with Google'), t('Allow Gmail and Calendar'), t('Kin can read and, with your OK, send for you')]} />
      <Text v="bodyS" color="textSecondary">
        {t("Your Google login is kept sealed on Kin's server and can be removed any time in Settings.")}
      </Text>
      {note ? <Pill label={note} color="warning" /> : null}
      <Button
        icon="globe"
        label={busy ? t('Opening Google…') : t('Connect Google')}
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          const r = await linkGoogle();
          setBusy(false);
          if (r === 'need_account') router.push('/account/sign-up');
          else setNote(msg[r] ? t(msg[r]) : null);
        }}
      />
    </Card>
  );
}
