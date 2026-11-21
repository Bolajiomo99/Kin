import { router } from 'expo-router';
import { KinOverlay } from '../../modules/kin-overlay';
import { useChat } from '@/state/chat';
import { Card, Chip, Header, Label, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { View } from 'react-native';

const apps = ['WhatsApp', 'Telegram', 'X', 'Instagram', 'Facebook', 'LinkedIn', 'TikTok', 'SMS'];

export default function Social() {
  const full = KinOverlay?.isFullBuild() ?? false;
  const accessibility = KinOverlay?.isAccessibilityOn() ?? false;
  const send = useChat((s) => s.send);
  const ask = (q: string) => {
    router.push('/(tabs)/chat');
    send(q);
  };
  return (
    <Screen>
      <Header title="Socials and messages" />
      <Text color="textSecondary">
        {full
          ? 'In the full version I can read your message notifications, reply and send for you (I always ask first unless you tell me not to).'
          : 'I write the message or post and open the app with it ready. You just press send.'}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip icon="message" label="Reply to someone" onPress={() => ask('Help me reply to a message.')} />
        <Chip icon="edit" label="Write a post" onPress={() => ask('Help me write a social media post.')} />
        {full ? <Chip icon="bell" label="What did I miss?" onPress={() => ask('Summarise my recent message notifications.')} /> : null}
      </View>
      <Label>WORKS WITH</Label>
      <Card>
        <Text>{apps.join(' · ')}</Text>
      </Card>
      {full ? (
        <Card style={{ gap: 4 }}>
          <Row icon="eye" title="Phone helper" sub={accessibility ? 'On: I can read and tap for you' : 'Off: turn on so I can send for you'} right="chev" onPress={() => KinOverlay?.openAccessibilitySettings()} />
          <Row icon="bell" title="Message notifications" sub={KinOverlay?.isNotificationAccessOn() ? 'On: I can see and reply to messages' : 'Off: turn on so I can tell you what you missed'} right="chev" onPress={() => KinOverlay?.openNotificationAccessSettings()} />
        </Card>
      ) : (
        <Card tint="moon" style={{ gap: 4 }}>
          <Text v="titleS">Want me to send for you?</Text>
          <Text v="bodyS" color="textSecondary">
            Google Play doesn't allow apps like me to send WhatsApp or SMS by themselves. The full version from Kin's website can, always with your OK.
          </Text>
        </Card>
      )}
    </Screen>
  );
}
