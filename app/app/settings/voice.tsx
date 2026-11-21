import { View } from 'react-native';
import { languageNames, translate } from '@/i18n';
import type { Lang } from '@/i18n/strings';
import { useSettings, type Voice } from '@/state/settings';
import { say } from '@/lib/voice';
import { Button, Card, Chip, Header, Input, Label, Row, Screen, Seg } from '@/ui/kit';

const voices: Voice[] = ['soft', 'bubbly', 'sleepy', 'brave'];

export default function VoiceSettings() {
  const s = useSettings();
  return (
    <Screen>
      <Header title="Name, voice and language" />
      <Input label="Your name" value={s.userName} onChangeText={(v) => s.set({ userName: v })} icon="user" maxLength={30} />
      <Input label="Kin's name" value={s.kinName} onChangeText={(v) => s.set({ kinName: v })} icon="sparkles" maxLength={20} />
      <Label>LANGUAGE</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(Object.keys(languageNames) as Lang[]).map((l) => (
          <Chip key={l} label={languageNames[l]} on={s.language === l} onPress={() => s.set({ language: l })} />
        ))}
      </View>
      <Card>
        <Row title="Mix languages" sub="Switch between languages the way you do" value={s.mixLanguages} onToggle={(v) => s.set({ mixLanguages: v })} />
      </Card>
      <Label>VOICE</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {voices.map((v) => (
          <Chip key={v} icon="volume" label={v[0].toUpperCase() + v.slice(1)} on={s.voice === v} onPress={() => s.set({ voice: v })} />
        ))}
      </View>
      <Label>SPEED</Label>
      <Seg options={['slow', 'normal', 'fast'] as const} value={s.speechRate} onChange={(v) => s.set({ speechRate: v })} labels={{ slow: 'Slow', normal: 'Normal', fast: 'Fast' }} />
      <Button v="secondary" icon="play" label="Hear Kin" onPress={() => say(translate(s.language, 'hatched', { user: s.userName, kin: s.kinName }))} />
    </Screen>
  );
}
