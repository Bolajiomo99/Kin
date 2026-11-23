import { View } from 'react-native';
import { useSettings } from '@/state/settings';
import { useUsage, monthKey } from '@/brain/usage';
import { Card, Chip, Header, Label, ProgressBar, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const limits = [2, 5, 10, 20, 50, 100];
const warns = [50, 80, 90];

export default function Usage() {
  const t = useT();
  const s = useSettings();
  const u = useUsage();
  const spent = u.month === monthKey() ? u.spent : 0;
  const pct = s.monthlyLimitUsd ? spent / s.monthlyLimitUsd : 0;
  return (
    <Screen>
      <Header title={t('Spending')} />
      <Text color="textSecondary">{t('You pay Anthropic directly for your key. I keep a running total on this phone and stop thinking when we hit your limit.')}</Text>
      <Card style={{ gap: 10 }}>
        <Text v="display">${spent.toFixed(2)}</Text>
        <Text v="bodyS" color="textSecondary">
          {t('this month · {n} thoughts · limit ${limit}', { n: u.month === monthKey() ? u.requests : 0, limit: s.monthlyLimitUsd })}
        </Text>
        <ProgressBar value={pct} color={pct >= 1 ? 'danger' : pct * 100 >= s.warnAtPct ? 'warning' : 'gold'} />
        <Text v="bodyS" color="textSecondary">
          {t('This is an estimate. Your real bill is at console.anthropic.com.')}
        </Text>
      </Card>
      <Label>{t('MONTHLY LIMIT')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {limits.map((l) => (
          <Chip key={l} label={`$${l}`} on={s.monthlyLimitUsd === l} onPress={() => s.set({ monthlyLimitUsd: l })} />
        ))}
      </View>
      <Label>{t('WARN ME AT')}</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {warns.map((w) => (
          <Chip key={w} label={`${w}%`} on={s.warnAtPct === w} onPress={() => s.set({ warnAtPct: w })} />
        ))}
      </View>
      <Card>
        <Row icon="sparkles" title={t('Think harder')} sub={t('Smarter answers for tricky jobs, costs a bit more')} value={s.smartModel} onToggle={(v) => s.set({ smartModel: v })} />
      </Card>
    </Screen>
  );
}
