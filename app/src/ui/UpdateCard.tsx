import { View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { installRelease, useUpdate } from '@/lib/update';
import { isCalm, isHidden, megabytes } from '@/lib/updatePure';
import { Button, Card, ProgressBar } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

/** What the new app file is and the button to get it. Used in the pop-up and in About Kin. */
export function UpdateOffer({ onLater }: { onLater?: () => void }) {
  const t = useT();
  const { release, phase, progress } = useUpdate();
  if (!release) return null;
  const busy = phase === 'downloading';
  return (
    <Card style={{ gap: 10 }}>
      <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
        <Text v="titleS">{t('A new Kin is ready')}</Text>
        <Text v="bodyS" color="soft">
          {busy
            ? t('Downloading… keep Kin open.')
            : phase === 'permission'
              ? t('Switch on "Allow from this source", then come back.')
              : phase === 'failed'
                ? t("That didn't work. Check your internet and try again.")
                : t('{n} MB. Wi-Fi is best. Everything you have in Kin stays.', { n: megabytes(release.size) })}
        </Text>
      </View>
      {busy ? (
        <ProgressBar value={progress} />
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button small icon="download" label={t('Update Kin')} onPress={installRelease} />
          {onLater ? <Button small v="ghost" label={t('Later')} onPress={onLater} /> : null}
        </View>
      )}
    </Card>
  );
}

/** Slides over the calm screens only, so it never covers a payment, a walk or a chat. */
export function UpdatePopup() {
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const { release, later, hide, phase } = useUpdate();
  if (!release || !isCalm(path) || path === '/settings/about') return null;
  if (phase === 'idle' && isHidden(later, release.build, Date.now())) return null;
  return (
    <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, zIndex: 10 }}>
      <UpdateOffer onLater={hide} />
    </View>
  );
}
