import { View } from 'react-native';
import { levelOf, levelProgress } from './engine';
import { usePet } from '@/state/pet';
import { Icon, type IconName } from '@/ui/Icon';
import { ProgressBar } from '@/ui/kit';
import { Text } from '@/ui/Text';
import type { ColorName } from '@/theme/tokens';
import { useT } from '@/i18n';

function Stat({ icon, label, value, color }: { icon: IconName; label: string; value: number; color: ColorName }) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name={icon} size={14} color={color} />
        <Text v="label" color="textSecondary">
          {label}
        </Text>
      </View>
      <ProgressBar value={value / 100} color={color} />
    </View>
  );
}

export function PetStats() {
  const t = useT();
  const { hunger, energy, joy } = usePet();
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <Stat icon="bowl" label={t('FULL')} value={hunger} color="warning" />
      <Stat icon="zap" label={t('ENERGY')} value={energy} color="moon" />
      <Stat icon="heart" label={t('JOY')} value={joy} color="gold" />
    </View>
  );
}

export function LevelBar() {
  const t = useT();
  const xp = usePet((s) => s.xp);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text v="label" color="gold">
          {t('LEVEL {n}', { n: levelOf(xp) })}
        </Text>
        <Text v="label" color="textSecondary">
          {t('{pct}% TO NEXT', { pct: Math.round(levelProgress(xp) * 100) })}
        </Text>
      </View>
      <ProgressBar value={levelProgress(xp)} />
    </View>
  );
}
