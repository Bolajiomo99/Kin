import { Modal, View } from 'react-native';
import { useEffect } from 'react';
import * as Haptics from 'expo-haptics';
import { usePet, useStage } from '@/state/pet';
import { addStars } from '@/state/garden';
import { useTheme } from '@/theme/ThemeProvider';
import { shadow } from '@/theme/tokens';
import { say } from '@/lib/voice';
import { useT } from '@/i18n';
import { Pet } from './Pet';
import { Button, Pill } from '@/ui/kit';
import { Text } from '@/ui/Text';

const stageNow = { egg: 'Now an egg!', hatchling: 'Now a hatchling!', young: 'Now a young fox!', grown: 'Now a grown fox!' };

/** Moon stars for reaching a level. Bigger levels give a little more. */
export const levelStars = (level: number) => 10 + level * 5;

/** Celebrates a new level, and says so out loud. Shows the new stage name when Kin grows into it. */
export function LevelUp() {
  const { c, scheme } = useTheme();
  const t = useT();
  const level = usePet((s) => s.justLeveled);
  const clear = usePet((s) => s.clearLevelUp);
  const stage = useStage();
  const grew = level === 2 || level === 5 || level === 12;

  useEffect(() => {
    if (!level) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    addStars(levelStars(level), 'level');
    say(t('proud', { level }));
  }, [level, t]);

  return (
    <Modal visible={!!level} transparent animationType="fade" onRequestClose={clear} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: 12, padding: 24, borderRadius: 32, backgroundColor: c.surface, ...shadow(scheme, 1.5) }}>
          <Pet stage={stage} size={200} mood="flying" />
          <Text v="titleL" center>
            {grew ? t('Kin grew!') : t('Level {n}!', { n: level ?? 0 })}
          </Text>
          <Text v="body" color="soft" center>
            {grew ? t(stageNow[stage]) : t('proud', { level: level ?? 0 })}
          </Text>
          <View>
            <Pill icon="star" label={t('+{n} moon stars', { n: levelStars(level ?? 0) })} />
          </View>
          <View style={{ alignSelf: 'stretch' }}>
            <Button label={t('Yay!')} onPress={clear} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
