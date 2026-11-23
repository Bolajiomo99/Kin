import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { forget, forgetAll, loadMemories, onMemoriesChange, type Memory } from '@/brain/memory';
import { Button, Card, Header, Input, Pill, Screen } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

export default function Memories() {
  const t = useT();
  const [mems, setMems] = useState<Memory[]>([]);
  const [q, setQ] = useState('');
  const [sure, setSure] = useState(false);
  const load = useCallback(() => loadMemories().then((m) => setMems([...m])), []);
  useEffect(() => {
    load();
    return onMemoriesChange(load) as () => void;
  }, [load]);
  const shown = mems.filter((m) => m.text.toLowerCase().includes(q.toLowerCase()));
  return (
    <Screen>
      <Header title={t('Memories')} />
      <Text color="textSecondary">{t("Things I remember about you. They're encrypted and stay on this phone. Delete anything you like.")}</Text>
      <Input value={q} onChangeText={setQ} placeholder={t('Search memories')} icon="search" />
      <Card style={{ gap: 10 }}>
        {shown.length === 0 ? <Text color="textSecondary">{mems.length ? t('Nothing matches.') : t("I don't remember anything yet. Tell me about yourself!")}</Text> : null}
        {shown.map((m) => (
          <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text>{m.text}</Text>
              <Pill label={t(m.kind)} color="moon" />
            </View>
            <Pressable accessibilityLabel={t('Forget')} hitSlop={8} onPress={() => forget(m.id)}>
              <Icon name="trash" size={18} color="textSecondary" />
            </Pressable>
          </View>
        ))}
      </Card>
      {mems.length ? (
        sure ? (
          <Button v="danger" label={t('Yes, forget everything')} onPress={async () => (await forgetAll(), setSure(false))} />
        ) : (
          <Button v="ghost" label={t('Forget everything')} onPress={() => setSure(true)} />
        )
      ) : null}
    </Screen>
  );
}
