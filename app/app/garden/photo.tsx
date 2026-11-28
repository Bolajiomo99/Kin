import { useState } from 'react';
import { Share, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Pet, type PetMood } from '@/pet/Pet';
import { DecorArt, GardenScene } from '@/pet/art';
import { skyAt, type Sky } from '@/pet/garden';
import { useGarden, type Photo } from '@/state/garden';
import { useStage } from '@/state/pet';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { shadow } from '@/theme/tokens';
import { Bubble, Button, Chip, Header, Input, Label, Screen } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const POSES: { id: PetMood; name: string }[] = [
  { id: 'happy', name: 'Happy' },
  { id: 'idle', name: 'Hello' },
  { id: 'flying', name: 'Flying' },
  { id: 'thinking', name: 'Thinking' },
  { id: 'sleepy', name: 'Sleepy' },
];
const FRAMES: { id: string; name: string; sky: Sky }[] = [
  { id: 'night', name: 'Moonlight', sky: 'night' },
  { id: 'day', name: 'Sunny', sky: 'day' },
  { id: 'dusk', name: 'Sunset', sky: 'dusk' },
  { id: 'dawn', name: 'Morning', sky: 'dawn' },
];

/** A photo card: the garden in a chosen light, Kin in a pose, and a little caption. */
export function PhotoCard({ p, size }: { p: Pick<Photo, 'pose' | 'frame' | 'note'>; size: number }) {
  const { c, scheme } = useTheme();
  const stage = useStage();
  const wearing = useGarden((s) => s.wearing);
  const sky = FRAMES.find((f) => f.id === p.frame)?.sky ?? skyAt(new Date().getHours());
  return (
    <View style={{ width: size, padding: size * 0.04, paddingBottom: size * 0.14, borderRadius: size * 0.06, backgroundColor: '#FFFDF8', ...shadow(scheme) }}>
      <View style={{ width: '100%', aspectRatio: 1, borderRadius: size * 0.04, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' }}>
        <View style={{ position: 'absolute', inset: 0, transform: [{ scale: 1.2 }], top: -size * 0.9 }}>
          <GardenScene sky={sky} />
        </View>
        <Pet stage={stage} size={size * 0.78} mood={p.pose as PetMood} still />
        {wearing.includes('starScarf') ? (
          <View style={{ position: 'absolute', left: size * 0.33, bottom: size * 0.2 }}>
            <DecorArt id="starScarf" size={size * 0.3} />
          </View>
        ) : null}
      </View>
      <Text v="bubble" center numberOfLines={1} style={{ color: '#2B2148', position: 'absolute', bottom: size * 0.035, left: 10, right: 10, fontSize: Math.max(11, size * 0.05) }}>
        {p.note}
      </Text>
      <View style={{ display: 'none', backgroundColor: c.bg }} />
    </View>
  );
}

export default function PhotoMode() {
  const t = useT();
  const { width } = { width: 360 };
  const kinName = useSettings((s) => s.kinName);
  const album = useGarden((s) => s.album);
  const save = useGarden((s) => s.savePhoto);
  const [pose, setPose] = useState<PetMood>('happy');
  const [frame, setFrame] = useState(FRAMES[0].id);
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  const caption = note.trim() || t('Me and {kin}', { kin: kinName });

  return (
    <Screen>
      <Header title={t('Photo')} />
      <Bubble text={saved ? t('Saved in our album! Do another?') : t('Strike a pose! Pick how I stand and the light.')} />
      <View style={{ alignItems: 'center' }}>
        <PhotoCard p={{ pose, frame, note: caption }} size={Math.min(320, width - 40)} />
      </View>
      <Label>{t('Pose')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {POSES.map((p) => (
          <Chip key={p.id} label={t(p.name)} on={pose === p.id} onPress={() => { setPose(p.id); setSaved(false); }} />
        ))}
      </View>
      <Label>{t('Light')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {FRAMES.map((f) => (
          <Chip key={f.id} label={t(f.name)} on={frame === f.id} onPress={() => { setFrame(f.id); setSaved(false); }} />
        ))}
      </View>
      <Input label={t('Caption')} placeholder={t('Me and {kin}', { kin: kinName })} value={note} onChangeText={setNote} maxLength={40} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button
            label={t('Save to album')}
            icon="camera"
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              save({ pose, frame, note: caption });
              setSaved(true);
            }}
          />
        </View>
        <Button v="soft" label={t('Share')} icon="share" onPress={() => Share.share({ message: t('{caption} 🦊🌙 Made with Kin, kinmi.me', { caption }) }).catch(() => {})} />
      </View>
      {album.length ? (
        <>
          <Label>{t('Our album')}</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {album.slice(0, 12).map((p) => (
              <PhotoCard key={p.id} p={p} size={150} />
            ))}
          </View>
        </>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Icon name="photo" size={18} color="soft" />
          <Text v="bodyS" color="soft">
            {t('Your saved photos show up here and in the diary.')}
          </Text>
        </View>
      )}
    </Screen>
  );
}
