import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ApiError } from '@/lib/api';
import { careApi, categoryWords, linkBank, naira, pumpBankAlerts, type Goal } from '@/lib/care';
import { proveItsYou } from '@/lib/sight';
import { useMoney } from '@/state/money';
import { addStars } from '@/state/garden';
import { Bubble, Button, Card, Chip, Header, Input, Label, Note, ProgressBar, Row, Screen, Sheet, Toggle } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

// Money in the Kin app (Moon Garden look): your balance, strange charges, the week, bills,
// savings goals and the safety lock. Kin only reads your bank; it never moves money from here.

const LIMITS = [10_000, 30_000, 50_000, 100_000, 250_000];

export default function Money() {
  const t = useT();
  const { summary: s, status, loading, error, load } = useMoney();
  const [msg, setMsg] = useState<string | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [lockOpen, setLockOpen] = useState(false);
  const [gName, setGName] = useState('');
  const [gTarget, setGTarget] = useState('');
  const [gMonths, setGMonths] = useState<number | null>(3);
  const [lOn, setLOn] = useState(false);
  const [lAbove, setLAbove] = useState(30_000);
  const [lName, setLName] = useState('');
  const [lPhone, setLPhone] = useState('');

  useFocusEffect(
    useCallback(() => {
      pumpBankAlerts()
        .catch(() => [])
        .then(() => load());
    }, [load]),
  );

  const saveGoals = async (goals: Goal[]) => {
    const r = await careApi.goals(goals).catch(() => null);
    if (!r) return setMsg(t('Could not save. Try again.'));
    await load();
    return r.goals;
  };

  const addGoal = async () => {
    const n = Number(gTarget);
    if (!gName.trim() || !n) return;
    const g: Goal = { id: Math.random().toString(36).slice(2, 10), name: gName.trim(), target: n, saved: 0, by: gMonths ? new Date(Date.now() + gMonths * 30.4 * 86_400_000).toISOString() : null, createdAt: new Date().toISOString() };
    const r = await saveGoals([...(s?.goals ?? []), g]);
    const made = r?.find((x) => x.id === g.id);
    setGoalOpen(false);
    setGName('');
    setGTarget('');
    if (made?.plan?.weekly) setMsg(`${t('Put aside')} ${naira(made.plan.weekly)} ${t('a week and you will get there.')}`);
  };

  const putIn = async (g: Goal, n: number) => {
    const r = await saveGoals((s?.goals ?? []).map((x) => (x.id === g.id ? { ...x, saved: x.saved + n } : x)));
    if (r?.find((x) => x.id === g.id)?.plan?.done) {
      addStars(5, `goal:${g.name}`);
      setMsg(`${t('You reached')} ${g.name}! +5 ⭐`);
    }
  };

  const openLock = () => {
    setLOn(s?.lock.on ?? false);
    setLAbove(s?.lock.above ?? 30_000);
    setLName(s?.lock.trusted?.name ?? '');
    setLPhone(s?.lock.trusted?.phone ?? '');
    setLockOpen(true);
  };

  const saveLock = async () => {
    if (!(await proveItsYou(t('Change your safety lock'))).ok) return;
    try {
      const r = await careApi.lock({ on: lOn, above: lAbove, trusted: lPhone.trim() ? { name: lName.trim(), phone: lPhone.trim() } : null });
      await load();
      setLockOpen(false);
      setMsg(r.waitsUntil ? `${t('Loosening waits a day to keep you safe. It changes on')} ${new Date(r.waitsUntil).toLocaleString()}.` : t('Safety lock saved.'));
    } catch (e) {
      const code = e instanceof ApiError ? e.message : '';
      setMsg(code === 'bad_phone' ? t('That phone number does not look right.') : code === 'needs_trusted_person' ? t('Add the person who says yes to big sends.') : t('Could not save. Try again.'));
    }
  };

  if (!s) {
    return (
      <Screen>
        <Header title={t('Money')} />
        {loading ? <ActivityIndicator /> : <Note icon="alert" color="peach" text={error === 'offline' ? t('You are offline.') : t('Sign in to Kin to use money care.')} />}
      </Screen>
    );
  }

  const w = s.week;
  return (
    <Screen>
      <Header title={t('Money')} />
      <Card tint="mint">
        <Text v="label">{s.linked ? t('In your bank') : t('From your last bank alert')}</Text>
        <Text v="display">{s.balance != null ? naira(s.balance) : '—'}</Text>
        {s.checkedAt ? <Text v="tiny" color="textSecondary">{`${t('Checked')} ${new Date(s.checkedAt).toLocaleString()}`}</Text> : null}
      </Card>
      {msg ? <Bubble text={msg} /> : null}

      {s.flags.map((f) => (
        <Card key={`${f.txnId}:${f.why}`} tint="peach">
          <Text v="bodyBold">{f.level === 'danger' ? t('This looks strange') : t('Worth a look')}</Text>
          <Text v="bodyS">{f.speech}</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <Chip label={t('It was me')} icon="check" onPress={async () => { await careApi.seen([`${f.txnId}:${f.why}`]).catch(() => {}); load(); }} />
            <Chip label={t('Not me')} icon="alert" onPress={() => setMsg(t('Call your bank now and ask them to block your card.'))} />
          </View>
        </Card>
      ))}

      <Label>{t('This week')}</Label>
      <Card>
        <Text v="bodyS">{s.weekSpeech}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
          <Text v="bodyBold">{`↓ ${naira(w.came)}`}</Text>
          <Text v="bodyBold">{`↑ ${naira(w.went)}`}</Text>
          {w.biggest ? <Text v="bodyS" color="textSecondary">{`${t('Most on')} ${categoryWords(w.biggest)}`}</Text> : null}
        </View>
      </Card>

      <Label>{t('Savings goals')}</Label>
      {s.goals.map((g) => (
        <Card key={g.id}>
          <Text v="bodyBold">{`${g.name} · ${naira(g.saved)} / ${naira(g.target)}`}</Text>
          <ProgressBar value={(g.plan?.pct ?? 0) / 100} color={g.plan?.onTrack ? 'mint' : 'gold'} />
          {!g.plan?.done ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {[1000, 5000, g.plan?.weekly ?? 10000].map((n, i) => (
                <Chip key={`${n}-${i}`} label={`+${naira(n)}`} onPress={() => putIn(g, n)} />
              ))}
              <Chip label={t('Remove')} icon="trash" onPress={() => saveGoals(s.goals.filter((x) => x.id !== g.id))} />
            </View>
          ) : null}
        </Card>
      ))}
      <Button v="secondary" icon="plus" label={t('New goal')} onPress={() => setGoalOpen(true)} />

      {s.bills.length ? <Label>{t('Bills coming')}</Label> : null}
      {s.bills.slice(0, 4).map((b) => (
        <Row key={b.name} icon="calendar" iconColor="peach" title={`${b.name} · ${naira(b.amount)}`} sub={`${t('Around')} ${new Date(b.next).toDateString()}`} />
      ))}

      <Label>{t('Safety')}</Label>
      <Row icon="lock" iconColor="lav" title={t('Safety lock')} sub={s.lock.on ? `${t('Big sends above')} ${naira(s.lock.above)} ${t('need a yes from')} ${s.lock.trusted?.name ?? ''}` : t('Off')} onPress={openLock} />
      {s.linked ? (
        <Row icon="wallet" iconColor="mint" title={t('Bank linked (read only)')} sub={t('Tap to unlink')} onPress={async () => { await careApi.unlink().catch(() => {}); load(); }} />
      ) : (
        <Row
          icon="wallet"
          iconColor="gold"
          title={t('Link my bank (read only)')}
          sub={status?.publicKey ? t('Through your bank’s own page') : t('Not switched on yet')}
          onPress={async () => {
            if (!status?.publicKey) return;
            const r = await linkBank(status.publicKey);
            if (r === 'linked') load(true);
            else if (r === 'failed') setMsg(t('That did not work. Try again later.'));
          }}
        />
      )}

      <Sheet visible={goalOpen} onClose={() => setGoalOpen(false)} title={t('New goal')}>
        <Input label={t('What for?')} value={gName} onChangeText={setGName} icon="star" />
        <Input label={t('How much (naira)?')} value={gTarget} onChangeText={(x) => setGTarget(x.replace(/\D/g, ''))} keyboardType="number-pad" icon="wallet" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[1, 3, 6, 12].map((m) => (
            <Chip key={m} label={`${m} ${m === 1 ? t('month') : t('months')}`} on={gMonths === m} onPress={() => setGMonths(m)} />
          ))}
          <Chip label={t('No date')} on={gMonths === null} onPress={() => setGMonths(null)} />
        </View>
        <Button label={t('Save goal')} onPress={addGoal} />
      </Sheet>

      <Sheet visible={lockOpen} onClose={() => setLockOpen(false)} title={t('Safety lock')}>
        <Text v="bodyS" color="textSecondary">{t('Big sends wait for a yes from someone you trust, by text. Loosening the lock waits a day.')}</Text>
        <Toggle value={lOn} onChange={setLOn} label={t('Lock big sends')} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {LIMITS.map((n) => (
            <Chip key={n} label={naira(n)} on={lAbove === n} onPress={() => setLAbove(n)} />
          ))}
        </View>
        <Input label={t('Trusted person')} value={lName} onChangeText={setLName} icon="user" />
        <Input label={t('Their phone')} value={lPhone} onChangeText={setLPhone} keyboardType="phone-pad" icon="phone" />
        <Button icon="lock" label={t('Save')} onPress={saveLock} />
      </Sheet>
    </Screen>
  );
}
