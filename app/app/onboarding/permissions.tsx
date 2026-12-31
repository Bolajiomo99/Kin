import { useCallback, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useT, type StringKey } from '@/i18n';
import { askPerm, hasPerm, permIds, type PermId } from '@/lib/perms';
import { Button, Card, Pill, Row } from '@/ui/kit';
import { Onboard } from '@/ui/Onboard';
import type { IconName } from '@/ui/Icon';

const all: { id: PermId; icon: IconName; title: StringKey; sub: string }[] = [
  { id: 'notify', icon: 'bell', title: 'permNotify', sub: 'permNotifySub' },
  { id: 'mic', icon: 'mic', title: 'permMic', sub: Platform.OS === 'ios' ? 'Tap to talk' : 'permMicSub' },
  { id: 'overlay', icon: 'apps', title: 'permOverlay', sub: 'permOverlaySub' },
];
const items = all.filter((i) => permIds.includes(i.id));

export default function Permissions() {
  const t = useT();
  const [granted, setGranted] = useState<Record<PermId, boolean>>({ notify: false, mic: false, overlay: false });

  const refresh = useCallback(async () => {
    const next = { ...granted };
    for (const i of items) next[i.id] = await hasPerm(i.id);
    setGranted(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Overlay permission is granted in system settings, so look again when we come back.
  useFocusEffect(
    useCallback(() => {
      refresh();
      const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
      return () => sub.remove();
    }, [refresh]),
  );

  return (
    <Onboard step={4} title={t('permsTitle')} body={t('permsBody')} footer={<Button label={t('next')} onPress={() => router.push('/onboarding/hatch')} />}>
      <Card style={{ gap: 8 }}>
        {items.map((i) => (
          <Row
            key={i.id}
            icon={i.icon}
            title={t(i.title)}
            sub={t(i.sub)}
            right={
              granted[i.id] ? (
                <Pill label={t('allowed')} color="success" />
              ) : (
                <Button
                  v="secondary"
                  label={t('allow')}
                  say={`${t('allow')}: ${t(i.title)}`}
                  onPress={async () => {
                    const ok = await askPerm(i.id);
                    setGranted((g) => ({ ...g, [i.id]: ok }));
                  }}
                />
              )
            }
          />
        ))}
      </Card>
    </Onboard>
  );
}
