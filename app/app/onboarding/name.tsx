import { useState } from 'react';
import { router } from 'expo-router';
import { useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import { Button, Input } from '@/ui/kit';
import { Onboard } from '@/ui/Onboard';
import { Text } from '@/ui/Text';

export default function Name() {
  const t = useT();
  const set = useSettings((s) => s.set);
  const [user, setUser] = useState(useSettings.getState().userName);
  const [kin, setKin] = useState(useSettings.getState().kinName || 'Kin');
  const ok = user.trim().length > 0 && kin.trim().length > 0;
  return (
    <Onboard
      step={1}
      title={t('nameTitle')}
      footer={
        <Button
          label={t('next')}
          disabled={!ok}
          onPress={() => {
            set({ userName: user.trim(), kinName: kin.trim() });
            router.push('/onboarding/language');
          }}
        />
      }
    >
      <Input label={t('yourName')} value={user} onChangeText={setUser} autoFocus autoCapitalize="words" maxLength={30} icon="user" />
      <Text v="titleM" style={{ marginTop: 12 }}>
        {t('kinNameTitle')}
      </Text>
      <Input label={t('kinName')} value={kin} onChangeText={setKin} autoCapitalize="words" maxLength={20} icon="sparkles" />
    </Onboard>
  );
}
