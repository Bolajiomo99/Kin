import { useState } from 'react';
import { View } from 'react-native';
import { languageNames, speechLocale, talkLocales, translate, useT } from '@/i18n';
import type { Lang } from '@/i18n/strings';
import { useSettings, type Voice } from '@/state/settings';
import { say } from '@/lib/voice';
import { needsFlip, setLanguage } from '@/lib/language';
import { Button, Card, Chip, Header, Input, Label, Pill, Row, Screen, Seg } from '@/ui/kit';
import { Text } from '@/ui/Text';

const voices: Voice[] = ['soft', 'bubbly', 'sleepy', 'brave'];

export default function VoiceSettings() {
  const t = useT();
  const s = useSettings();
  const [flipping, setFlipping] = useState(false);
  const [moreTalk, setMoreTalk] = useState(false);
  const talk = s.talkLanguage ?? speechLocale[s.language];
  const talkName = talkLocales.find((l) => l.tag === talk)?.name ?? talk;

  const pick = async (l: Lang) => {
    if (l === s.language) return;
    if (needsFlip(l)) setFlipping(true);
    await setLanguage(l);
  };

  return (
    <Screen>
      <Header title={t('Name, voice and language')} />
      <Input label={t('Your name')} value={s.userName} onChangeText={(v) => s.set({ userName: v })} icon="user" maxLength={30} />
      <Input label={t("Kin's name")} value={s.kinName} onChangeText={(v) => s.set({ kinName: v })} icon="sparkles" maxLength={20} />

      <Label>{t('APP LANGUAGE')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(Object.keys(languageNames) as Lang[]).map((l) => (
          <Chip key={l} label={languageNames[l]} on={s.language === l} onPress={() => pick(l)} />
        ))}
      </View>
      {flipping ? <Pill label={t('Turning the screen around for right-to-left…')} color="moon" /> : null}
      <Text v="bodyS" color="textSecondary">
        {t('anyLanguage')}
      </Text>
      <Card>
        <Row title={t('Mix languages')} sub={t('Switch between languages the way you do')} value={s.mixLanguages} onToggle={(v) => s.set({ mixLanguages: v })} />
      </Card>

      <Label>{t('WHEN YOU TALK TO ME')}</Label>
      <Card style={{ gap: 8 }}>
        <Row icon="mic" title={t('I listen for')} sub={s.talkLanguage ? talkName : t('Same as the app ({lang})', { lang: talkName })} right="chev" onPress={() => setMoreTalk(!moreTalk)} />
        {moreTalk ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 4 }}>
            <Chip label={t('Same as the app')} on={!s.talkLanguage} onPress={() => (s.set({ talkLanguage: null }), setMoreTalk(false))} />
            {talkLocales.map((l) => (
              <Chip key={l.tag} label={l.name} on={s.talkLanguage === l.tag} onPress={() => (s.set({ talkLanguage: l.tag }), setMoreTalk(false))} />
            ))}
          </View>
        ) : null}
        <Text v="bodyS" color="textSecondary">
          {t("Your phone turns speech into words, so it needs to know which language to listen for. Typing works in every language. I always read my answer aloud in the language I wrote it in.")}
        </Text>
      </Card>

      <Label>{t('VOICE')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {voices.map((v) => (
          <Chip key={v} icon="volume" label={t(v[0].toUpperCase() + v.slice(1))} on={s.voice === v} onPress={() => s.set({ voice: v })} />
        ))}
      </View>
      <Label>{t('SPEED')}</Label>
      <Seg options={['slow', 'normal', 'fast'] as const} value={s.speechRate} onChange={(v) => s.set({ speechRate: v })} labels={{ slow: t('Slow'), normal: t('Normal'), fast: t('Fast') }} />
      <Button v="secondary" icon="play" label={t('Hear Kin')} onPress={() => say(translate(s.language, 'hatched', { user: s.userName, kin: s.kinName }))} />
    </Screen>
  );
}
