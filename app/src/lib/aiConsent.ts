import { Alert, AppState, Platform } from 'react-native';
import { tNow } from '@/i18n';
import { useSettings } from '@/state/settings';

// On iPhone, Apple wants a clear yes before anything personal goes to someone else's AI.
// Kin asks once, the first time it's needed; Settings > Privacy and data changes the answer.

let asking: Promise<boolean> | null = null;

export async function mayAskAi(): Promise<boolean> {
  if (Platform.OS !== 'ios') return true;
  const { aiOk, set } = useSettings.getState();
  if (aiOk !== null) return aiOk;
  if (AppState.currentState !== 'active') return false;
  asking ??= new Promise<boolean>((done) => {
    const answer = (yes: boolean) => {
      set({ aiOk: yes });
      asking = null;
      done(yes);
    };
    Alert.alert(
      tNow('May I use smart answers?'),
      tNow("For smart answers I send what you ask, any photo you show me, and the bits of your chat, memories, email or calendar that help, to Anthropic, the company behind the Claude AI. You can change this in Settings, Privacy and data."),
      [
        { text: tNow('Not now'), style: 'cancel', onPress: () => answer(false) },
        { text: tNow('Yes, you may'), onPress: () => answer(true) },
      ],
    );
  });
  return asking;
}
