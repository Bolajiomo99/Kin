import { View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha } from '@/theme/tokens';
import { Button, Card } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useChat, type ChatItem } from '@/state/chat';
import { useT } from '@/i18n';

const errors: Record<string, { text: string; action?: { label: string; go: () => void } }> = {
  no_key: { text: "I need a Claude key to think. Add one and we're good.", action: { label: 'Add key', go: () => router.push('/settings/key') } },
  no_credits: { text: "I'm out of Kin credits for smart answers. Top up, or I'll keep giving quick free answers.", action: { label: 'Get credits', go: () => router.push('/settings/credits') } },
  bad_key: { text: "My key isn't working anymore. Maybe it was removed or ran out of credit.", action: { label: 'Fix key', go: () => router.push('/settings/key') } },
  budget: { text: "We've hit this month's spending limit, so I'm resting my brain.", action: { label: 'Change limit', go: () => router.push('/settings/usage') } },
  offline: { text: "I can't reach the internet right now. I'll be here when you're back online." },
  busy: { text: 'Lots of foxes are thinking at once. Try again in a moment.' },
  refused: { text: "I can't help with that one. Want to try something else?" },
  no_consent: { text: "I only give smart answers once you say I may send your question to Anthropic's AI.", action: { label: 'Change that', go: () => router.push('/settings/privacy') } },
  error: { text: 'Something went wrong on my side. Try again?' },
};

export function ChatRow({ item }: { item: ChatItem }) {
  const t = useT();
  const { c } = useTheme();
  const answer = useChat((s) => s.answer);

  if (item.kind === 'user')
    return (
      <View style={{ alignSelf: 'flex-end', maxWidth: '82%', backgroundColor: c.gold, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderBottomRightRadius: 6 }}>
        <Text color="textOnAccent">{item.text}</Text>
      </View>
    );

  if (item.kind === 'kin')
    return (
      <View style={{ alignSelf: 'flex-start', maxWidth: '86%', backgroundColor: c.bgGlass, borderWidth: 1, borderColor: alpha(c.glow, 0.35), paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderBottomLeftRadius: 6 }}>
        <Text v="bubble">{item.text}</Text>
      </View>
    );

  if (item.kind === 'action')
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 4 }}>
        <Icon name={item.ok === false ? 'x' : item.ok ? 'check' : 'sparkles'} size={14} color={item.ok === false ? 'danger' : item.ok ? 'success' : 'moon'} />
        <Text v="bodyS" color="textSecondary" style={{ flexShrink: 1 }}>
          {item.text}
        </Text>
      </View>
    );

  if (item.kind === 'approval') {
    const sensitive = item.reason === 'sensitive';
    return (
      <Card tint={sensitive ? 'warning' : 'moon'} style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Icon name={sensitive ? 'shield' : 'bulb'} size={18} color={sensitive ? 'warning' : 'moon'} />
          <Text v="label" color={sensitive ? 'warning' : 'moon'}>
            {sensitive ? t('PRIVATE OR MONEY · NEEDS YOU') : item.reason === 'quiet' ? t('QUIET HOURS · OK TO DO THIS?') : t('OK TO DO THIS?')}
          </Text>
        </View>
        <Text v="titleS">{item.text}</Text>
        {item.answer === null ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button v="secondary" label={t('No')} onPress={() => answer(item.id, false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('Yes, do it')} onPress={() => answer(item.id, true)} />
            </View>
          </View>
        ) : (
          <Text v="bodyS" color={item.answer ? 'success' : 'textSecondary'}>
            {item.answer ? t('You said yes') : t('You said no')}
          </Text>
        )}
      </Card>
    );
  }

  if (item.kind !== 'error') return null;
  const e = errors[item.code] ?? errors.error;
  return (
    <Card tint="danger" style={{ gap: 8 }}>
      <Text>{t(e.text)}</Text>
      {e.action ? <Button v="secondary" label={t(e.action.label)} onPress={e.action.go} /> : null}
    </Card>
  );
}
