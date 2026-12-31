import { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useT } from '@/i18n';
import { phoneLocked, unlockPhone } from '@/lib/lock';
import { openWhenLocked } from '@/lib/lockPure';
import { muteForLock, say } from '@/lib/voice';
import { useSettings } from '@/state/settings';

/**
 * Kin can show over the lock screen so "Hey Kin" and SOS work there. This keeps every private page
 * covered until the phone is unlocked, whatever was open when it was locked.
 */
export function useCovered() {
  const path = usePathname();
  const onboarded = useSettings((s) => s.onboarded);
  const [locked, setLocked] = useState(phoneLocked);
  const hidden = locked && phoneLocked() && onboarded && !openWhenLocked(path);
  // Something already going, like walking directions, keeps talking when the screen locks.
  const [openedLocked, setOpenedLocked] = useState(phoneLocked);
  if (hidden && openedLocked) muteForLock(true);
  useEffect(() => {
    setLocked(phoneLocked());
    setOpenedLocked(phoneLocked());
  }, [path]);
  useEffect(() => muteForLock(hidden && openedLocked), [hidden, openedLocked]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', () => setLocked(phoneLocked()));
    return () => sub.remove();
  }, []);
  // Unlocking sends no event of its own, so look while it is locked.
  useEffect(() => {
    if (!locked) return;
    const id = setInterval(() => setLocked(phoneLocked()), 700);
    return () => clearInterval(id);
  }, [locked]);
  return hidden;
}

export function LockCover() {
  const t = useT();
  useEffect(() => {
    if (useSettings.getState().mode === 'sight' && AppState.currentState === 'active') say(t('The phone is locked. Touch anywhere to unlock it, or say “Hey Kin”.'), { evenLocked: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View accessibilityViewIsModal style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#2B2466' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('The phone is locked. Touch to unlock it.')} onPress={() => unlockPhone()} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
        <Text style={{ color: '#FFF6E8', fontSize: 30, fontWeight: '800', textAlign: 'center' }}>{t('The phone is locked')}</Text>
        <Text style={{ color: '#FFF6E8', fontSize: 20, textAlign: 'center' }}>{t('Touch anywhere to unlock it, or say “Hey Kin”.')}</Text>
      </Pressable>
    </View>
  );
}
