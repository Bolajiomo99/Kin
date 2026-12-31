import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, View, Platform } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { buzz, speak } from '@/lib/sight';
import { careApi, linkBank, naira, pumpBankAlerts, type Flag } from '@/lib/care';
import { useMoney } from '@/state/money';
import { useEveryday } from '@/state/everyday';
import { Button, Card, Header, Hero, KinSays, Label, Row, Screen, Text, Tile, Tiles } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Money care home (design M1): your balance, anything strange, and the ways in.
// Kin only reads your bank. It never holds or moves money from here.

export default function MoneyCare() {
  const t = useT();
  const { summary: s, status, loading, error, load } = useMoney();
  const [note, setNote] = useState('');

  const tell = (x: string) => {
    setNote(x);
    speak(x);
  };

  useFocusEffect(
    useCallback(() => {
      (async () => {
        await pumpBankAlerts().catch(() => []);
        const r = await load();
        if (!r) return speak(useMoney.getState().error === 'offline' ? t('I am offline. Connect to the internet and try again.') : t('Sign in to Kin first, then I can watch your money with you.') + ' ' + t('Say “sign in” and I will open it.'));
        useEveryday.getState().note('We looked at your money together.');
        const first = r.flags[0];
        if (first) {
          buzz('warn');
          tell(first.speech);
        } else if (r.balance != null) tell(`${t('Your balance is')} ${naira(r.balance)}. ${r.weekSpeech}`);
        else tell(t('Link your bank, or let Kin read your bank alerts, and I will watch your money with you.'));
      })();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const link = async () => {
    if (!status?.publicKey) return tell(t('Bank linking is not switched on yet. Kin can still read your bank alerts.'));
    tell(t('Your bank’s own page will open. Ask someone you trust to help the first time if you like.'));
    const r = await linkBank(status.publicKey);
    if (r === 'linked') {
      buzz('ok');
      await load(true);
      tell(t('Linked! I can now see your balance. I can only look, never move money.'));
    } else if (r === 'failed') tell(t('That did not work. Nothing was changed. Try again later.'));
  };

  const seen = async (f: Flag, safe: boolean) => {
    await careApi.seen([`${f.txnId}:${f.why}`]).catch(() => {});
    await load();
    tell(safe ? t('Good. I will not ask about that one again.') : t('Call your bank now and ask them to block your card. The number is on the back of the card, and in your bank app.'));
  };

  if (!s && loading) {
    return (
      <Screen>
        <Header title={t('Money care')} />
        <ActivityIndicator size="large" />
      </Screen>
    );
  }

  if (!s) {
    return (
      <Screen>
        <Header title={t('Money care')} />
        <KinSays text={error === 'offline' ? t('I am offline. Connect to the internet and try again.') : t('Sign in to Kin first, then I can watch your money with you.')} mood="thinking" />
        <Button label={t('Try again')} onPress={() => load()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header eyebrow={t('Money care')} title={t('Your money')} />
      <Hero
        eyebrow={s.linked ? t('In your bank') : t('From your last bank alert')}
        big={s.balance != null ? naira(s.balance) : t('Not known yet')}
        small={s.checkedAt ? `${t('Checked')} ${new Date(s.checkedAt).toLocaleString()}` : undefined}
        tint="mint"
      />
      {note ? <KinSays text={note} mood={s.flags.length ? 'alert' : 'happy'} /> : null}

      {s.flags.map((f) => (
        <Card key={`${f.txnId}:${f.why}`} tint={f.level === 'danger' ? 'coral' : 'peach'}>
          <Text v="titleS">{f.level === 'danger' ? t('This looks strange') : t('Worth a look')}</Text>
          <Text v="body">{f.speech}</Text>
          <View style={{ gap: 8, marginTop: 10 }}>
            <Button v="secondary" icon="check" label={t('It was me')} onPress={() => seen(f, true)} />
            <Button v="danger" icon="phone" label={t('It was not me')} onPress={() => seen(f, false)} />
          </View>
        </Card>
      ))}

      <Tiles>
        <Tile id="send" icon="send" label={t('Send money')} tint="gold" onPress={() => router.push('/sight/money')} />
        <Tile id="week" icon="chart" label={t('My week')} sub={`${naira(s.week.went)} ${t('out')}`} tint="sky" onPress={() => router.push('/sight/money-care/week')} />
        <Tile id="goals" icon="piggy" label={t('Savings goals')} sub={s.goals.length ? `${s.goals.length}` : t('Start one')} tint="pink" onPress={() => router.push('/sight/money-care/goals')} />
        <Tile id="lock" icon="lock" label={t('Safety lock')} sub={s.lock.on ? `${t('On above')} ${naira(s.lock.above)}` : t('Off')} tint="lav" onPress={() => router.push('/sight/money-care/lock')} />
      </Tiles>

      {s.bills.length ? (
        <>
          <Label>{t('Bills coming')}</Label>
          {s.bills.slice(0, 4).map((b) => (
            <Row key={b.name} icon="cal" iconColor="peach" title={`${b.name} · ${naira(b.amount)}`} sub={`${t('Around')} ${new Date(b.next).toDateString()}`} onPress={() => speak(`${b.name}, about ${naira(b.amount)}, around ${new Date(b.next).toDateString()}.`)} />
          ))}
        </>
      ) : null}

      <Label>{t('How Kin sees your money')}</Label>
      {s.linked ? (
        <Row
          icon="wallet"
          iconColor="mint"
          title={t('Bank linked (read only)')}
          sub={t('Tap to unlink')}
          onPress={async () => {
            await careApi.unlink().catch(() => {});
            await load();
            tell(t('Unlinked. I can no longer see your bank.'));
          }}
        />
      ) : (
        <Button icon="wallet" label={t('Link my bank (read only)')} onPress={link} />
      )}
      {Platform.OS === 'android' ? <Row icon="bell" iconColor="sky" title={t('Bank alerts')} sub={t('Kin reads your bank SMS and app alerts on this phone')} onPress={() => Linking.openSettings()} /> : null}
    </Screen>
  );
}
