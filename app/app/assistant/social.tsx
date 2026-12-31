import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { KinOverlay } from '../../modules/kin-overlay';
import { useChat } from '@/state/chat';
import { Card, Chip, Header, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { BuildCompare, SocialApps, socialLevel } from '@/ui/SocialApps';
import { useT } from '@/i18n';

export default function Social() {
  const t = useT();
  const [level, setLevel] = useState(socialLevel());
  // Come back from Android settings and show the new state straight away.
  useFocusEffect(useCallback(() => setLevel(socialLevel()), []));
  // Android settings is a different app, so check again whenever Kin comes back to the front.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && setLevel(socialLevel()));
    return () => sub.remove();
  }, []);
  const helper = level === 'helper' || level === 'helperOff';
  const send = useChat((s) => s.send);
  const ask = (q: string) => {
    router.push('/(tabs)/chat');
    send(q);
  };
  return (
    <Screen>
      <Header title={t('WhatsApp and socials')} />
      <Text color="textSecondary">
        {helper
          ? t('I can read your WhatsApp and other messages, tell you what you missed, and reply for you. I always ask before sending unless you tell me not to.')
          : t('I write the message or post and open the app with it ready. You just press send.')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip icon="message" label={t('Reply on WhatsApp')} onPress={() => ask(t('Help me reply to a WhatsApp message.'))} />
        <Chip icon="edit" label={t('Write a post')} onPress={() => ask(t('Help me write a social media post.'))} />
        <Chip icon="play" label={t('Saved videos')} onPress={() => router.push('/assistant/saved')} />
        {helper ? <Chip icon="bell" label={t('What did I miss?')} onPress={() => ask(t('Summarise my recent WhatsApp and message notifications.'))} /> : null}
      </View>
      {helper ? (
        <Card style={{ gap: 4 }}>
          <Row icon="bell" title={t('Message access')} sub={KinOverlay?.isNotificationAccessOn() ? t('On: I can see and reply to messages') : t('Off: tap to let me read WhatsApp and other messages')} right="chev" onPress={() => KinOverlay?.openNotificationAccessSettings()} />
          <Row icon="eye" title={t('Phone helper')} sub={KinOverlay?.isAccessibilityOn() ? t('On: I can tap send for you') : t('Off: tap so I can send for you')} right="chev" onPress={() => KinOverlay?.openAccessibilitySettings()} />
          {level === 'helperOff' ? (
            <Row icon="alert" iconColor="warning" title={t('Switch greyed out?')} sub={t('Android blocks this for apps from the web at first. Tap, then ⋮ (top right), then Allow restricted settings, then try again.')} right="chev" onPress={() => Linking.openSettings()} />
          ) : null}
        </Card>
      ) : null}
      <SocialApps />
      {Platform.OS === 'ios' ? null : <BuildCompare />}
    </Screen>
  );
}
