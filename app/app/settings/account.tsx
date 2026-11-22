import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { api, hasSession, signOut, type Me } from '@/lib/api';
import { pushKin } from '@/lib/sync';
import { linkGoogle, unlinkGoogle, useGoogle } from '@/services/google';
import { Button, Card, Header, Label, Pill, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';

export default function Account() {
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
        <Header title="Account" />
        <Text color="textSecondary">Kin works without an account. Make one to back up your fox and connect Gmail and Calendar.</Text>
        <Button label="Create account" onPress={() => router.push('/account/sign-up')} />
        <Button v="secondary" label="Sign in" onPress={() => router.push('/account/sign-in')} />
      </Screen>
    );

  return (
    <Screen>
      <Header title="Account" />
      <Card style={{ gap: 4 }}>
        <Text v="titleS">{me?.name || 'You'}</Text>
        <Text v="bodyS" color="textSecondary">
          {me?.email ?? '…'}
        </Text>
      </Card>
      <Card style={{ gap: 4 }}>
        <Row icon="download" title="Back up my fox now" sub="Levels and settings. Never your key or memories." onPress={async () => (await pushKin(), setNote('Backed up!'))} right="chev" />
      </Card>
      {note ? <Pill label={note} color="success" /> : null}
      <Label>CONNECTED</Label>
      <Card style={{ gap: 4 }}>
        <Row icon="globe" title="Google (Gmail and Calendar)" sub={google.linked ? google.email ?? 'Connected' : 'Not connected'} right={<Button v={google.linked ? 'ghost' : 'secondary'} label={google.linked ? 'Remove' : 'Connect'} onPress={() => (google.linked ? unlinkGoogle() : linkGoogle())} />} />
        <Row icon="message" title="WhatsApp and socials" sub="Works through your phone, no sign-in needed" right="chev" onPress={() => router.push('/assistant/social')} />
      </Card>
      <Button
        v="secondary"
        label="Sign out"
        onPress={async () => {
          await signOut();
          setSignedIn(false);
        }}
      />
      {sure ? (
        <Button
          v="danger"
          label="Yes, delete my account forever"
          onPress={async () => {
            await api('/me', { method: 'DELETE' }).catch(() => {});
            await signOut();
            google.set({ linked: false, email: null });
            setSignedIn(false);
          }}
        />
      ) : (
        <Button v="ghost" label="Delete account" onPress={() => setSure(true)} />
      )}
    </Screen>
  );
}
