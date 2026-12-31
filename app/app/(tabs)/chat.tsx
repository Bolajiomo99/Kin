import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, KeyboardAvoidingView, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha, shadow } from '@/theme/tokens';
import { useChat } from '@/state/chat';
import { STARTERS } from '@/brain/freeChores';
import { useSettings } from '@/state/settings';
import { useStage } from '@/state/pet';
import { useListen } from '@/lib/listen';
import { useKeyboardVisible } from '@/lib/keyboard';
import { KinOverlay } from '../../modules/kin-overlay';
import { Pet } from '@/pet/Pet';
import { ChatRow } from '@/chat/Items';
import { Chip } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { isRtl, useT } from '@/i18n';


export default function Chat() {
  const t = useT();
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const typing = useKeyboardVisible();
  const { items, busy, send, stop } = useChat();
  const kinName = useSettings((s) => s.kinName) || 'Kin';
  const lang = useSettings((s) => s.language);
  const stage = useStage();
  const [text, setText] = useState('');
  const list = useRef<FlatList>(null);
  const voice = useListen((t) => send(t, 'voice'));
  const params = useLocalSearchParams<{ voice?: string }>();

  // Opened by "Hey Kin" or a long press on the floating fox: start listening straight away.
  useEffect(() => {
    if (params.voice === '1') {
      KinOverlay?.clearWakeNotice?.();
      voice.start();
      // Cleared so the next "Hey Kin" or shortcut starts listening again.
      router.setParams({ voice: '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.voice]);

  // The newest words stay in sight when the keyboard comes up.
  useEffect(() => {
    const later = setTimeout(() => list.current?.scrollToEnd({ animated: false }), 80);
    return () => clearTimeout(later);
  }, [typing]);

  const submit = () => {
    const t = text.trim();
    if (!t || busy) return;
    setText('');
    send(t);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bgBase }} behavior="padding">
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pet stage={stage} size={44} still />
        <View style={{ flex: 1 }}>
          <Text v="titleM">{kinName}</Text>
          <Text v="bodyS" color={busy ? 'moon' : 'textSecondary'}>
            {busy ? t('thinking…') : voice.listening ? t('listening…') : t('Here for you')}
          </Text>
        </View>
      </View>

      <FlatList
        ref={list}
        data={items}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => <ChatRow item={item} />}
        contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        onLayout={() => list.current?.scrollToEnd({ animated: false })}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingTop: 40 }}>
            <Pet stage={stage} size={160} mood={busy ? 'thinking' : voice.listening ? 'listening' : 'happy'} />
            <Text v="titleM" center>
              {t("Say anything, I'm listening")}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {STARTERS.map((s) => (
                <Chip key={s} label={t(s)} onPress={() => send(t(s))} />
              ))}
            </View>
          </View>
        }
      />

      {voice.partial ? (
        <Text v="bodyS" color="moon" style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
          {voice.partial}
        </Text>
      ) : null}
      {voice.error === 'mic' ? (
        <Text v="bodyS" color="warning" style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
          {t('I need the microphone to hear you. Allow it in Settings.')}
        </Text>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginHorizontal: 12, marginBottom: typing ? 8 : insets.bottom + 92, padding: 6, borderRadius: 28, backgroundColor: c.surface, ...shadow(scheme) }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('Message {kin}…', { kin: kinName })}
          placeholderTextColor={c.textSecondary}
          multiline
          textAlign={isRtl(lang) ? 'right' : 'left'}
          style={{ flex: 1, maxHeight: 120, minHeight: 44, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 22, backgroundColor: c.bgRaised, color: c.textPrimary, fontFamily: 'Manrope_500Medium', fontSize: 15 }}
        />
        {busy ? (
          <RoundBtn icon="x" onPress={stop} label={t('Stop')} bg={c.bgRaised} fg="textPrimary" />
        ) : text.trim() ? (
          <RoundBtn icon="send" onPress={submit} label={t('Send')} bg={c.gold} fg="textOnAccent" />
        ) : (
          <RoundBtn icon="mic" onPress={voice.listening ? voice.stop : voice.start} label={voice.listening ? t('Stop listening') : t('Talk')} bg={voice.listening ? alpha(c.moon, 0.3) : c.gold} fg={voice.listening ? 'moon' : 'textOnAccent'} />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function RoundBtn({ icon, onPress, label, bg, fg }: { icon: 'x' | 'send' | 'mic'; onPress: () => void; label: string; bg: string; fg: 'textPrimary' | 'textOnAccent' | 'moon' }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} color={fg} />
    </Pressable>
  );
}
