import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useSaved } from '@/state/saved';
import { Button, Card, Header, Input, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

export default function SavedScreen() {
  const t = useT();
  const items = useSaved((s) => s.items);
  const add = useSaved((s) => s.add);
  const remove = useSaved((s) => s.remove);
  const [link, setLink] = useState('');
  const ok = /^https?:\/\//i.test(link.trim());
  return (
    <Screen>
      <Header title={t('Saved posts and videos')} />
      <Text color="textSecondary">
        {t('Paste a link from YouTube, TikTok, Instagram or anywhere, or just tell me "save this video" in chat. Tap one to open it again.')}
      </Text>
      <Card style={{ gap: 10 }}>
        <Input label={t('Link')} value={link} onChangeText={setLink} icon="globe" autoCapitalize="none" keyboardType="url" placeholder="https://youtu.be/…" />
        <Button label={t('Save it')} disabled={!ok} onPress={() => (add({ url: link }), setLink(''))} />
      </Card>
      {items.length ? (
        <Card style={{ gap: 4 }}>
          {items.map((i) => (
            <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Row icon={i.app === 'YouTube' ? 'play' : 'share'} title={i.title} sub={`${i.app}${i.note ? ` · ${i.note}` : ''}`} onPress={() => Linking.openURL(i.url).catch(() => {})} />
              </View>
              <Button v="ghost" label={t('Remove')} onPress={() => remove(i.id)} />
            </View>
          ))}
        </Card>
      ) : (
        <Text center color="textSecondary">
          {t('Nothing saved yet.')}
        </Text>
      )}
    </Screen>
  );
}
