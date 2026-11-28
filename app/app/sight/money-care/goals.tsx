import { useState } from 'react';
import { View } from 'react-native';
import { buzz, speak, spokenAmount } from '@/lib/sight';
import { careApi, naira, type Goal } from '@/lib/care';
import { useMoney } from '@/state/money';
import { useListen } from '@/lib/listen';
import { addStars } from '@/lib/sightStars';
import { Button, Card, Chip, Header, Input, KinSays, Label, Meter, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Savings goals (design M4): a name, how much, by when. Kin works out the weekly amount and cheers you on.

const WHEN = [
  ['1 month', 30],
  ['3 months', 91],
  ['6 months', 182],
  ['1 year', 365],
] as const;

export default function Goals() {
  const t = useT();
  const s = useMoney((x) => x.summary);
  const load = useMoney((x) => x.load);
  const goals = s?.goals ?? [];
  const [adding, setAdding] = useState(goals.length === 0);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [days, setDays] = useState<number | null>(91);
  const [note, setNote] = useState('');

  const tell = (x: string) => {
    setNote(x);
    speak(x);
  };
  const save = async (list: Goal[]) => {
    const r = await careApi.goals(list).catch(() => null);
    if (!r) return tell(t('I could not save that. Try again.'));
    await load();
    return r.goals;
  };

  const listen = useListen((said) => {
    if (!name) {
      setName(said);
      tell(`${said}. ${t('How much do you want to save?')}`);
    } else {
      const n = spokenAmount(said);
      if (n) {
        setTarget(String(n));
        tell(`${naira(n)}. ${t('Now pick when.')}`);
      } else tell(t('Please say the amount again, like fifty thousand naira.'));
    }
  });

  const add = async () => {
    const n = Number(target);
    if (!name.trim() || !n) return tell(t('Tell me a name and an amount first.'));
    const g: Goal = { id: Math.random().toString(36).slice(2, 10), name: name.trim(), target: n, saved: 0, by: days ? new Date(Date.now() + days * 86_400_000).toISOString() : null, createdAt: new Date().toISOString() };
    const r = await save([...goals, g]);
    const made = r?.find((x) => x.id === g.id);
    if (!made) return;
    buzz('ok');
    setAdding(false);
    setName('');
    setTarget('');
    tell(made.plan?.weekly ? `${t('Saved! Put aside')} ${naira(made.plan.weekly)} ${t('each week and you will reach it.')}` : t('Saved! I will cheer you on.'));
  };

  const putIn = async (g: Goal, amount: number) => {
    const r = await save(goals.map((x) => (x.id === g.id ? { ...x, saved: x.saved + amount } : x)));
    const now = r?.find((x) => x.id === g.id);
    if (!now) return;
    buzz('ok');
    if (now.plan?.done) {
      addStars(5, `Reached ${g.name}`);
      tell(`${t('You did it! You reached')} ${g.name}! ${t('Five moon stars for you.')}`);
    } else tell(`${naira(now.saved)} ${t('of')} ${naira(now.target)}. ${now.plan?.pct ?? 0}% ${t('there.')}`);
  };

  return (
    <Screen>
      <Header eyebrow={t('Money care')} title={t('Savings goals')} />
      {note ? <KinSays text={note} /> : null}
      {goals.map((g) => (
        <Card key={g.id} tint={g.plan?.done ? 'mint' : 'pink'}>
          <Text v="titleS">{g.name}</Text>
          <Meter pct={g.plan?.pct ?? 0} label={`${naira(g.saved)} ${t('of')} ${naira(g.target)}`} tint={g.plan?.onTrack ? 'mint' : 'gold'} />
          {g.plan?.weekly && !g.plan.done ? <Text v="bodyS">{`${naira(g.plan.weekly)} ${t('a week')} · ${g.plan.onTrack ? t('on track') : t('a little behind')}`}</Text> : null}
          {!g.plan?.done ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {[1000, 5000, g.plan?.weekly ?? 10000].map((a, i) => (
                <Chip key={`${a}-${i}`} label={`+ ${naira(a)}`} onPress={() => putIn(g, a)} />
              ))}
            </View>
          ) : null}
          <Button v="ghost" label={t('Remove')} onPress={() => save(goals.filter((x) => x.id !== g.id))} />
        </Card>
      ))}
      {adding ? (
        <Card>
          <Label>{t('A new goal')}</Label>
          <Input label={t('What for?')} value={name} onChangeText={setName} icon="star" placeholder={t('School fees, a phone, rent…')} />
          <Input label={t('How much (naira)?')} value={target} onChangeText={(x) => setTarget(x.replace(/\D/g, ''))} keyboardType="number-pad" icon="hash" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {WHEN.map(([label, d]) => (
              <Chip key={label} label={t(label)} on={days === d} onPress={() => setDays(d)} />
            ))}
            <Chip label={t('No date')} on={days === null} onPress={() => setDays(null)} />
          </View>
          <Button v="secondary" icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Say it instead')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />
          <Button icon="check" label={t('Save goal')} onPress={add} />
        </Card>
      ) : (
        <Button icon="plus" label={t('Start a new goal')} onPress={() => setAdding(true)} />
      )}
    </Screen>
  );
}
