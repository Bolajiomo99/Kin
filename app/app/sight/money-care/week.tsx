import { useEffect } from 'react';
import { View } from 'react-native';
import { speak } from '@/lib/sight';
import { categoryWords, naira } from '@/lib/care';
import { useMoney } from '@/state/money';
import { Card, Header, KinSays, Label, Meter, Row, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// My week (design M3): what came in, what went out, the biggest thing, and last week to compare.

export default function MoneyWeek() {
  const t = useT();
  const s = useMoney((x) => x.summary);
  useEffect(() => {
    if (s) speak(s.weekSpeech);
  }, [s]);
  if (!s) return <Screen><Header title={t('My week')} sub={t('I cannot see your money yet. Open Money care first, and sign in there.')} /></Screen>;
  const w = s.week;
  const change = w.lastWeekWent ? Math.round(((w.went - w.lastWeekWent) / w.lastWeekWent) * 100) : null;
  return (
    <Screen>
      <Header eyebrow={t('Money care')} title={t('My week')} />
      <KinSays text={s.weekSpeech} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card tint="mint" style={{ flex: 1 }}>
          <Text v="label">{t('Came in')}</Text>
          <Text v="titleM">{naira(w.came)}</Text>
        </Card>
        <Card tint="peach" style={{ flex: 1 }}>
          <Text v="label">{t('Went out')}</Text>
          <Text v="titleM">{naira(w.went)}</Text>
        </Card>
      </View>
      {w.biggest ? <Meter pct={w.went ? (w.biggestAmount / w.went) * 100 : 0} label={`${t('Most went on')} ${categoryWords(w.biggest)}: ${naira(w.biggestAmount)}`} tint="gold" /> : null}
      {change != null ? (
        <Card>
          <Text v="body">{change > 0 ? `${t('You spent')} ${change}% ${t('more than last week.')}` : change < 0 ? `${t('You spent')} ${-change}% ${t('less than last week. Well done!')}` : t('The same as last week.')}</Text>
        </Card>
      ) : null}
      {w.charges ? (
        <Card tint="coral">
          <Text v="body">{`${t('Bank charges this week')}: ${naira(w.charges)}`}</Text>
        </Card>
      ) : null}
      <Label>{t('Latest')}</Label>
      {s.recent.slice(0, 12).map((x) => (
        <Row
          key={x.id}
          icon={x.type === 'credit' ? 'down' : 'up'}
          iconColor={x.type === 'credit' ? 'mint' : 'peach'}
          title={`${x.type === 'credit' ? '+' : '−'}${naira(x.amount)}`}
          sub={`${x.narration || t('No description')} · ${new Date(x.at).toLocaleDateString()}`}
          onPress={() => speak(`${naira(x.amount)} ${x.type === 'credit' ? 'came in' : 'went out'}, ${x.narration}, on ${new Date(x.at).toDateString()}.`)}
        />
      ))}
    </Screen>
  );
}
