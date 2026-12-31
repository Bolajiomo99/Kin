import { useEffect, useRef } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useListen } from '@/lib/listen';
import { buzz, leaving, spokenAmount, useTell } from '@/lib/sight';
import { salesSpeech, spokenSale, spokenStock } from '@/lib/sightDayPure';
import { useShopBook } from '@/state/shopbook';
import { Button, Header, Hero, KinSays, Label, Row, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// My business: say what you sold, hear the day's total, and Kin keeps count of what is left.
// Everything stays on this phone and works with no internet.

const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;
const startOf = (daysAgo: number) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.getTime();
};

export default function Business() {
  const t = useT();
  const { said } = useLocalSearchParams<{ said?: string }>();
  const { sales, stock, sell, undo, setStock, dropStock } = useShopBook();
  const [note, tell] = useTell();
  const since = (days: number) => useShopBook.getState().sales.filter((s) => s.at >= startOf(days));

  const undoLast = () => {
    const s = undo();
    tell(s ? `${t('Taken out:')} ${s.qty} ${s.item}, ${s.total.toLocaleString('en-NG')} ${t('naira.')}` : t('There is nothing to undo.'));
  };

  const hear = (words: string) => {
    if (/\b(undo|remove|delete|cancel|wrong|mistake)\b/i.test(words)) return undoLast();
    const s = spokenSale(words, spokenAmount);
    if (s) {
      const r = sell(s);
      buzz('ok');
      const total = since(0).reduce((a, x) => a + x.total, 0);
      const left = r.left == null ? '' : r.left <= 3 ? ` ${t('Only')} ${r.left} ${t('left. Time to buy more.')}` : ` ${r.left} ${t('left.')}`;
      return tell(`${t('Saved:')} ${s.qty} ${s.item} ${t('for')} ${s.total.toLocaleString('en-NG')} ${t('naira.')}${left} ${t('Today is now')} ${total.toLocaleString('en-NG')} ${t('naira. Say undo if that is wrong.')}`);
    }
    const st = spokenStock(words);
    if (st) {
      const n = setStock(st.item, st.qty, st.add);
      buzz('ok');
      return tell(`${t('Okay. You have')} ${n} ${st.item}.`);
    }
    if (/\bweek\b/i.test(words)) return tell(salesSpeech(since(6), t('this week')));
    if (/\bmonth\b/i.test(words)) return tell(salesSpeech(since(29), t('in the last 30 days')));
    if (/\b(stock|left|remain)/i.test(words)) {
      const items = Object.entries(useShopBook.getState().stock);
      return tell(items.length ? `${t('You have')} ${items.map(([k, n]) => `${n} ${k}`).join(', ')}.` : t('No stock saved yet. Say something like: I have 20 loaves of bread.'));
    }
    if (/\bsold\b/i.test(words)) return tell(t('How much was it? Say it all together, like: I sold two loaves for one thousand naira.'));
    tell(salesSpeech(since(0), t('today')));
  };

  const ran = useRef(false);
  useEffect(() => {
    if (!ran.current) {
      ran.current = true;
      if (said) hear(said);
      else tell(`${salesSpeech(since(0), t('today'))} ${t('Tap the button at the bottom and tell me what you sold.')}`);
    }
    return leaving;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const listen = useListen(hear);
  const today = sales.filter((s) => s.at >= startOf(0));

  return (
    <Screen footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Tap and tell me')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header eyebrow={t('My business')} title={t('Sales today')} />
      <Hero big={naira(today.reduce((a, s) => a + s.total, 0))} small={`${today.length} ${today.length === 1 ? t('sale') : t('sales')}`} tint="gold" />
      {note ? <KinSays text={note} /> : null}
      <Button v="secondary" icon="chart" label={t('My week')} direct onPress={() => tell(salesSpeech(since(6), t('this week')))} />
      {sales.length ? <Button v="secondary" icon="undo" label={t('Undo the last sale')} onPress={undoLast} /> : null}
      {today.length ? <Label>{t('Today')}</Label> : null}
      {today.slice(0, 20).map((s) => (
        <Row key={s.id} icon="tag" iconColor="gold" title={`${s.qty} ${s.item} · ${naira(s.total)}`} sub={new Date(s.at).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })} />
      ))}
      <Label>{t('Stock')}</Label>
      {Object.entries(stock).map(([k, n]) => (
        <Row key={k} icon="bag" iconColor={n <= 3 ? 'coral' : 'mint'} title={`${n} ${k}`} sub={t('Touch twice to stop counting this')} onPress={() => (dropStock(k), tell(`${t('Okay, I stopped counting')} ${k}.`))} />
      ))}
      {!Object.keys(stock).length ? <Text color="muted">{t('Say: I have 20 loaves of bread, and I will count down as you sell.')}</Text> : null}
    </Screen>
  );
}
