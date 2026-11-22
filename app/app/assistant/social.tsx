import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { KinOverlay } from '../../modules/kin-overlay';
import { useChat } from '@/state/chat';
import { Card, Chip, Header, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { BuildCompare, SocialApps, socialLevel } from '@/ui/SocialApps';

export default function Social() {
  const [level, setLevel] = useState(socialLevel());
  // Come back from Android settings and show the new state straight away.
  useFocusEffect(useCallback(() => setLevel(socialLevel()), []));
  const helper = level === 'helper' || level === 'helperOff';
  const send = useChat((s) => s.send);
  const ask = (q: string) => {
    router.push('/(tabs)/chat');
    send(q);
  };
  return (
    <Screen>
      <Header title="WhatsApp and socials" />
      <Text color="textSecondary">
        {helper
          ? 'I can read your WhatsApp and other messages, tell you what you missed, and reply for you. I always ask before sending unless you tell me not to.'
          : 'I write the message or post and open the app with it ready. You just press send.'}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip icon="message" label="Reply on WhatsApp" onPress={() => ask('Help me reply to a WhatsApp message.')} />
        <Chip icon="edit" label="Write a post" onPress={() => ask('Help me write a social media post.')} />
        {helper ? <Chip icon="bell" label="What did I miss?" onPress={() => ask('Summarise my recent WhatsApp and message notifications.')} /> : null}
      </View>
      {helper ? (
        <Card style={{ gap: 4 }}>
          <Row icon="bell" title="Message access" sub={KinOverlay?.isNotificationAccessOn() ? 'On: I can see and reply to messages' : 'Off: tap to let me read WhatsApp and other messages'} right="chev" onPress={() => KinOverlay?.openNotificationAccessSettings()} />
          <Row icon="eye" title="Phone helper" sub={KinOverlay?.isAccessibilityOn() ? 'On: I can tap send for you' : 'Off: tap so I can send for you'} right="chev" onPress={() => KinOverlay?.openAccessibilitySettings()} />
        </Card>
      ) : null}
      <SocialApps />
      <BuildCompare />
    </Screen>
  );
}
