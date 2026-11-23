import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { api, hasSession, signOut, type Me } from '@/lib/api';
import { pushKin } from '@/lib/sync';
import { linkGoogle, unlinkGoogle, useGoogle } from '@/services/google';
import { Button, Card, Header, Label, Pill, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

export default function Account() {
  const t = useT();
  const [me, setMe] = useState<Me | null>(null);
  const [signedIn, setSignedIn] = useState(hasSession());
  const [note, setNote] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const google = useGoogle();

  useEffect(() => {
    if (signedIn) api<Me & { google: { email: string | null } | null }>('/me').then((m) => (setMe(m), google.set({ linked: !!m.google, email: m.google?.email ?? null }))).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);

  if (!signedIn)
    return (
      <Screen>
        <Header title={t('Account')} />
        <Text color="textSecondary">{t('Kin works without an account. Make one to back up your fox and connect Gmail and Calendar.')}</Text>
        <Button label={t('Create account')} onPress={() => router.push('/account/sign-up')} />
        <Button v="secondary" label={t('Sign in')} onPress={() => router.push('/account/sign-in')} />
      </Screen>
    );

  return (
    <Screen>
      <Header title={t('Account')} />
      <Card style={{ gap: 4 }}>
        <Text v="titleS">{me?.name || t('You')}</Text>
        <Text v="bodyS" color="textSecondary">
          {me?.email ?? '…'}
        </Text>
      </Card>
      <Card style={{ gap: 4 }}>
        <Row icon="download" title={t('Back up my fox now')} sub={t('Levels and settings. Never your key or memories.')} onPress={async () => (await pushKin(), setNote(t('Backed up!')))} right="chev" />
      </Card>
      {note ? <Pill label={note} color="success" /> : null}
      <Label>{t('CONNECTED')}</Label>
      <Card style={{ gap: 4 }}>
        <Row icon="globe" title={t('Google (Gmail and Calendar)')} sub={google.linked ? google.email ?? t('Connected') : t('Not connected')} right={<Button v={google.linked ? 'ghost' : 'secondary'} label={google.linked ? t('Remove') : t('Connect')} onPress={() => (google.linked ? unlinkGoogle() : linkGoogle())} />} />
        <Row icon="message" title={t('WhatsApp and socials')} sub={t('Works through your phone, no sign-in needed')} right="chev" onPress={() => router.push('/assistant/social')} />
      </Card>
      <Button
        v="secondary"
        label={t('Sign out')}
        onPress={async () => {
          await signOut();
          setSignedIn(false);
        }}
      />
      {sure ? (
        <Button
          v="danger"
          label={t('Yes, delete my account forever')}
          onPress={async () => {
            await api('/me', { method: 'DELETE' }).catch(() => {});
            await signOut();
            google.set({ linked: false, email: null });
            setSignedIn(false);
          }}
        />
      ) : (
        <Button v="ghost" label={t('Delete account')} onPress={() => setSure(true)} />
      )}
    </Screen>
  );
}
