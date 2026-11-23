import { router } from 'expo-router';
import { languageNames, useT } from '@/i18n';
import type { Lang } from '@/i18n/strings';
import { useSettings, type Voice } from '@/state/settings';
import { say } from '@/lib/voice';
import { translate } from '@/i18n';
import { Button, Card, Chip, Row } from '@/ui/kit';
import { Onboard } from '@/ui/Onboard';
import { setLanguage } from '@/lib/language';
import { Text } from '@/ui/Text';
import { View } from 'react-native';

const langs = Object.keys(languageNames) as Lang[];
const voices: { id: Voice; label: string }[] = [
  { id: 'soft', label: 'Soft' },
  { id: 'bubbly', label: 'Bubbly' },
  { id: 'sleepy', label: 'Sleepy' },
  { id: 'brave', label: 'Brave' },
];

export default function Language() {
  const t = useT();
  const { language, mixLanguages, voice, userName, kinName, set } = useSettings();
  const preview = (v: Voice) => say(translate(language, 'hatched', { user: userName, kin: kinName }), { voice: v });
  return (
    <Onboard step={2} title={t('langTitle')} footer={<Button label={t('next')} onPress={() => router.push('/onboarding/key')} />}>
      <Card style={{ gap: 4 }}>
        {langs.map((l) => (
          <Row key={l} title={languageNames[l]} onPress={() => setLanguage(l, { restart: false })} right={language === l ? <Text color="gold">●</Text> : <Text color="textSecondary">○</Text>} />
        ))}
      </Card>
      <Card>
        <Row title={t('mix')} value={mixLanguages} onToggle={(v) => set({ mixLanguages: v })} />
      </Card>
      <Text v="bodyS" color="textSecondary">
        {t('anyLanguage')}
      </Text>
      <Text v="titleM" style={{ marginTop: 8 }}>
        {t('voiceTitle')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {voices.map((v) => (
          <Chip
            key={v.id}
            label={t(v.label)}
            icon="volume"
            on={voice === v.id}
            onPress={() => {
              set({ voice: v.id });
              preview(v.id);
            }}
          />
        ))}
      </View>
    </Onboard>
  );
}
