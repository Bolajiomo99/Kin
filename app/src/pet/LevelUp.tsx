import { Modal, View } from 'react-native';
import { useEffect } from 'react';
import * as Haptics from 'expo-haptics';
import { usePet, useStage } from '@/state/pet';
import { useTheme } from '@/theme/ThemeProvider';
import { alpha } from '@/theme/tokens';
import { say } from '@/lib/voice';
import { useT } from '@/i18n';
import { Pet } from './Pet';
import { Button } from '@/ui/kit';
import { Text } from '@/ui/Text';

const stageNow = { egg: 'Now an egg!', hatchling: 'Now a hatchling!', young: 'Now a young fox!', grown: 'Now a grown fox!' };

/** Celebrates a new level. Shows the new stage name when Kin grows into it. */
export function LevelUp() {
  const { c } = useTheme();
  const t = useT();
  const level = usePet((s) => s.justLeveled);
  const clear = usePet((s) => s.clearLevelUp);
  const stage = useStage();
  const grew = level === 2 || level === 5 || level === 12;

  useEffect(() => {
    if (!level) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    say(t('proud', { level }));
  }, [level, t]);

  return (
    <Modal visible={!!level} transparent animationType="fade" onRequestClose={clear}>
      <View style={{ flex: 1, backgroundColor: alpha(c.bgBase, 0.88), alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
        <Pet stage={stage} size={240} mood="flying" />
        <Text v="display" center>
          {t('proud', { level: level ?? 0 })}
        </Text>
        {grew ? (
          <Text v="titleM" color="gold" center>
            {t(stageNow[stage])}
          </Text>
        ) : null}
        <View style={{ alignSelf: 'stretch' }}>
          <Button label={t('Yay!')} onPress={clear} />
        </View>
      </View>
    </Modal>
  );
}
