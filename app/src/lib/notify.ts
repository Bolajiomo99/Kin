import { useEffect } from 'react';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { routineInfo, type RoutineId } from '@/state/routines';
import { useChat } from '@/state/chat';
import { tNow } from '@/i18n';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Tapping a routine notification opens chat and lets Kin do that routine. */
export function useNotificationTaps() {
  useEffect(() => {
    const handle = (r: Notifications.NotificationResponse | null) => {
      const data = r?.notification.request.content.data as { kind?: string; routine?: RoutineId } | undefined;
      if (data?.kind === 'routine' && data.routine && routineInfo[data.routine]) {
        router.push('/(tabs)/chat');
        useChat.getState().send(tNow(routineInfo[data.routine].prompt), 'proactive');
      } else if (data?.kind === 'pill') router.push('/sight/pills');
      else if (data?.kind === 'reminder') router.push('/(tabs)/tasks');
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) handle(last);
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, []);
}
