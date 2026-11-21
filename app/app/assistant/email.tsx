import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useGoogle } from '@/services/google';
import { searchMail, type MailSummary } from '@/services/gmail';
import { useChat } from '@/state/chat';
import { useTheme } from '@/theme/ThemeProvider';
import { ConnectGoogle } from '@/ui/ConnectGoogle';
import { Button, Card, Chip, Header, Label, Pill } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const name = (from: string) => from.replace(/<.*>/, '').replace(/"/g, '').trim() || from;

export default function Email() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { linked, email } = useGoogle();
  const send = useChat((s) => s.send);
  const [mail, setMail] = useState<MailSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!useGoogle.getState().linked) return;
    setLoading(true);
    setErr(null);
    try {
      setMail(await searchMail('in:inbox newer_than:3d', 15));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not load email');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [linked, load]);

  const ask = (q: string) => {
    router.push('/(tabs)/chat');
    send(q);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bgBase }} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 8, gap: 14 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={c.gold} />}>
      <Header title="Email" />
      {!linked ? (
        <ConnectGoogle what="email" />
      ) : (
        <>
          <Text v="bodyS" color="textSecondary">
            Connected as {email}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip icon="sparkles" label="What needs me?" onPress={() => ask('Check my unread email and tell me only what needs my attention.')} />
            <Chip icon="edit" label="Write an email" onPress={() => ask('Help me write an email.')} />
            <Chip icon="search" label="Find an email" onPress={() => ask('Help me find an email.')} />
          </View>
          <Label>LAST 3 DAYS</Label>
          {err ? <Pill label={err} color="danger" /> : null}
          <Card style={{ gap: 12 }}>
            {mail.length === 0 && !loading ? <Text color="textSecondary">Inbox is quiet. Lovely.</Text> : null}
            {mail.map((m) => (
              <View key={m.id} style={{ gap: 2 }}>
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  {m.unread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.gold }} /> : null}
                  <Text v="titleS" numberOfLines={1} style={{ flex: 1 }}>
                    {name(m.from)}
                  </Text>
                </View>
                <Text v="bodyS" numberOfLines={1}>
                  {m.subject}
                </Text>
                <Text v="bodyS" color="textSecondary" numberOfLines={2}>
                  {m.snippet}
                </Text>
                <Button v="ghost" label="Ask Kin about this" onPress={() => ask(`Read the email with id ${m.id} and tell me what it says and if I need to do anything.`)} />
              </View>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}
