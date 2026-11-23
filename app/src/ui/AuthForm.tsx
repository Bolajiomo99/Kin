import { useState } from 'react';
import { router } from 'expo-router';
import { ApiError, signIn, signUp } from '@/lib/api';
import { pullKin } from '@/lib/sync';
import { useSettings } from '@/state/settings';
import { Button, Header, Input, Pill, Screen } from './kit';
import { Text } from './Text';
import { useCredits } from '@/state/credits';
import { useT } from '@/i18n';

const messages: Record<string, string> = {
  offline: "Can't reach Kin's server. Check your internet.",
  bad_login: "That email and password don't match.",
  email_taken: 'That email already has a Kin. Try signing in.',
  weak_password: 'Use at least 8 characters for your password.',
  bad_email: "That email doesn't look right.",
};

export function AuthForm({ mode }: { mode: 'in' | 'up' }) {
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(useSettings.getState().userName);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (mode === 'in') {
        await signIn(email.trim(), password);
        useCredits.getState().refresh();
        const restored = await pullKin();
        if (restored) {
          router.replace('/');
          return;
        }
        router.replace('/onboarding/name');
      } else {
        await signUp(email.trim(), password, name.trim());
        useCredits.getState().refresh();
        router.back();
      }
    } catch (e) {
      setErr(t(messages[e instanceof ApiError ? e.message : 'offline'] ?? 'Something went wrong. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen footer={<Button label={busy ? '…' : mode === 'in' ? t('Sign in') : t('Create account')} disabled={busy || !email || password.length < (mode === 'up' ? 8 : 1)} onPress={go} />}>
      <Header />
      <Text v="display">{mode === 'in' ? t('Welcome back') : t('Save your Kin')}</Text>
      <Text color="textSecondary">{mode === 'in' ? t('Sign in and your fox comes home with all its levels and memories.') : t('An account keeps your fox safe if you change phones.')}</Text>
      {mode === 'up' ? <Input label={t('Name')} value={name} onChangeText={setName} icon="user" /> : null}
      <Input label={t('Email')} value={email} onChangeText={setEmail} icon="mail" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Input label={t('Password')} value={password} onChangeText={setPassword} icon="lock" secureTextEntry autoComplete={mode === 'in' ? 'password' : 'new-password'} />
      {err ? <Pill label={err} color="danger" /> : null}
      {mode === 'in' ? <Button v="ghost" label={t('New here? Create an account')} onPress={() => router.replace('/account/sign-up')} /> : null}
    </Screen>
  );
}
