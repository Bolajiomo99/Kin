import { View } from 'react-native';
import { languageNames, translate } from '@/i18n';
import type { Lang } from '@/i18n/strings';
import { useSettings, type Voice } from '@/state/settings';
import { say } from '@/lib/voice';
import { Button, Card, Chip, Header, Input, Label, Row, Screen, Seg } from '@/ui/kit';
import { useT } from '@/i18n';

const voices: Voice[] = ['soft', 'bubbly', 'sleepy', 'brave'];

export default function VoiceSettings() {
  const t = useT();
  const s = useSettings();
  return (
    <Screen>
      <Header title={t('Name, voice and language')} />
      <Input label={t('Your name')} value={s.userName} onChangeText={(v) => s.set({ userName: v })} icon="user" maxLength={30} />
      <Input label={t("Kin's name")} value={s.kinName} onChangeText={(v) => s.set({ kinName: v })} icon="sparkles" maxLength={20} />
      <Label>{t('LANGUAGE')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(Object.keys(languageNames) as Lang[]).map((l) => (
          <Chip key={l} label={languageNames[l]} on={s.language === l} onPress={() => s.set({ language: l })} />
        ))}
      </View>
      <Card>
        <Row title={t('Mix languages')} sub={t('Switch between languages the way you do')} value={s.mixLanguages} onToggle={(v) => s.set({ mixLanguages: v })} />
      </Card>
      <Label>{t('VOICE')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {voices.map((v) => (
          <Chip key={v} icon="volume" label={v[0].toUpperCase() + v.slice(1)} on={s.voice === v} onPress={() => s.set({ voice: v })} />
        ))}
      </View>
      <Label>{t('SPEED')}</Label>
      <Seg options={['slow', 'normal', 'fast'] as const} value={s.speechRate} onChange={(v) => s.set({ speechRate: v })} labels={{ slow: t('Slow'), normal: t('Normal'), fast: t('Fast') }} />
      <Button v="secondary" icon="play" label={t('Hear Kin')} onPress={() => say(translate(s.language, 'hatched', { user: s.userName, kin: s.kinName }))} />
    </Screen>
  );
}
