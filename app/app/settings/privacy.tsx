import { useState } from 'react';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { useSettings } from '@/state/settings';
import { forgetAll } from '@/brain/memory';
import { useChat } from '@/state/chat';
import { useSession } from '@/brain/session';
import { clearKey } from '@/lib/keys';
import { Button, Card, Chip, Label, Row, Screen, Header } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { Platform, View } from 'react-native';
import { useT } from '@/i18n';

const forgets: { label: string; days: number | null }[] = [
  { label: 'Never', days: null },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '1 year', days: 365 },
];

export default function Privacy() {
  const t = useT();
  const s = useSettings();
  const [sure, setSure] = useState(false);
  return (
    <Screen>
      <Header title={t('Privacy and data')} />
      <Card style={{ gap: 6 }}>
        <Text v="titleS">{t('Where your stuff lives')}</Text>
        <Text v="bodyS" color="textSecondary">
          {t("Your Claude key, chats and memories stay on this phone. Chats go to Anthropic to get answers. Kin's server only keeps your account, a backup of your fox, and your Google link if you add one.")}
        </Text>
      </Card>
      <Card style={{ gap: 4 }}>
        {Platform.OS === 'ios' ? <Row title={t('Smart answers')} sub={t("Kin may send what you ask, and what it needs to answer, to Anthropic's AI (Claude)")} value={s.aiOk === true} onToggle={(v) => s.set({ aiOk: v })} /> : null}
        <Row title={t('Send crash reports')} sub={t('Helps fix bugs. No chats or personal info.')} value={s.crashReports} onToggle={(v) => s.set({ crashReports: v })} />
        <Row title={t('Share anonymous usage')} sub={t('Which screens get used, nothing else')} value={s.usageStats} onToggle={(v) => s.set({ usageStats: v })} />
      </Card>
      <Label>{t('FORGET UNUSED MEMORIES AFTER')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {forgets.map((f) => (
          <Chip key={f.label} label={f.label} on={s.autoForgetDays === f.days} onPress={() => s.set({ autoForgetDays: f.days })} />
        ))}
      </View>
      <Button v="secondary" label={t('Clear chat history')} onPress={() => (useChat.getState().clear(), useSession.getState().clear())} />
      <Button v="ghost" label={t('Privacy policy')} onPress={() => WebBrowser.openBrowserAsync('https://kinmi.me/privacy')} />
      {sure ? (
        <Button
          v="danger"
          label={t('Yes, erase everything on this phone')}
          onPress={async () => {
            await forgetAll();
            await clearKey();
            await AsyncStorage.clear();
            s.reset();
            router.replace('/onboarding');
          }}
        />
      ) : (
        <Button v="ghost" label={t('Erase everything on this phone')} onPress={() => setSure(true)} />
      )}
    </Screen>
  );
}
