import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { ApiError, hasSession } from '@/lib/api';
import { useListen } from '@/lib/listen';
import { useSettings } from '@/state/settings';
import { buzz, speakAndWait, proveItsYou, rhythmMatches, sightApi, speak, spokenAmount, spokenDigits, useSight, lockWords } from '@/lib/sight';
import { faceCheck } from '@/lib/faceCheck';
import { CHECK_LINE, voiceCheck } from '@/lib/voiceprint';
import { careApi, waitForSecondYes } from '@/lib/care';
import { speakerRole } from '@/state/voice';
import { mayDo } from '@/lib/voiceIdPure';
import { Button, Card, Header, Input, Row, Screen } from '@/ui/sight/kit';
import { RhythmPad } from '@/ui/RhythmPad';
import { Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Send money by voice or touch. Kin finds the account name, reads everything back, and
// only sends after you prove it's you. Nothing goes without your yes.

type Step = 'bank' | 'account' | 'amount' | 'review' | 'prove' | 'secondYes' | 'sending' | 'done';
type Review = Awaited<ReturnType<typeof sightApi.review>>;

const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;

export default function Money() {
  const t = useT();
  const rhythm = useSettings((s) => s.sight.rhythm);
  const { ref: returnedRef } = useLocalSearchParams<{ ref?: string }>();
  const [step, setStep] = useState<Step>('bank');
  const [banks, setBanks] = useState<{ name: string; code: string }[]>([]);
  const [q, setQ] = useState('');
  const [bank, setBank] = useState<{ name: string; code: string } | null>(null);
  const [account, setAccount] = useState('');
  const [amount, setAmount] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const refRef = useRef<string | null>(returnedRef ?? null);

  const tell = (line: string) => {
    setMsg(line);
    speak(line);
  };

  useEffect(() => {
    if (!hasSession()) return tell('Please sign in first. Sending money needs your Kin account.');
    sightApi
      .banks()
      .then((r) => setBanks(r.banks))
      .catch(() => tell("I couldn't get the list of banks. Check the internet."));
    if (returnedRef) {
      setStep('sending');
      poll(returnedRef);
    } else tell('Send money. First, which bank? Hold the talk button and say the bank, or type it.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return banks.slice(0, 6);
    return banks.filter((b) => b.name.toLowerCase().includes(s)).slice(0, 6);
  }, [q, banks]);

  const pickBank = (b: { name: string; code: string }) => {
    setBank(b);
    setStep('account');
    tell(`${b.name}. Now the 10 digit account number.`);
  };

  const toReview = async (amt = Number(amount)) => {
    if (!bank) return;
    setBusy(true);
    try {
      const r = await sightApi.review({ bankCode: bank.code, bankName: bank.name, account, amount: amt });
      setReview(r);
      setStep('review');
      tell(`${r.speech} Is that right? Tap Yes, send, or No.`);
    } catch (e) {
      const code = e instanceof ApiError ? e.message : '';
      tell(
        code === 'account_not_found'
          ? "I couldn't find that account. Please check the number and the bank."
          : code === 'bad_amount'
            ? 'The amount must be between 100 naira and 5 million naira.'
            : code === 'daily_limit' || code === 'new_payee_limit'
              ? 'That is more than your safe limit for today. You can send less, or change the limit with someone you trust.'
              : code === 'money_not_ready'
                ? 'Sending money is not switched on yet.'
                : "I couldn't check that. Try again.",
      );
      if (code === 'account_not_found') setStep('account');
    } finally {
      setBusy(false);
    }
  };

  const poll = async (ref: string) => {
    for (let i = 0; i < 40; i++) {
      const r = await sightApi.sendStatus(ref).catch(() => null);
      if (r?.status === 'sent') {
        setStep('done');
        buzz('ok');
        return tell('Sent! The money is on its way.');
      }
      if (r?.status === 'failed') {
        setStep('done');
        return tell(r.detail === 'card_declined' ? 'Your card was declined, so nothing was sent.' : 'It did not go through, and nothing was sent.');
      }
      if (r?.status === 'refunding' || r?.status === 'refunded') {
        setStep('done');
        buzz('warn');
        return tell(r.status === 'refunded' ? 'It could not reach them, so all your money is back on your card.' : 'It could not reach them. All your money, fees too, is going back to your card. Your bank may take a few days to show it.');
      }
      if (r?.detail === 'transfer_otp_on' && i === 3) tell('Your payment went through. The transfer is waiting for a final check by Kin. It may take a few minutes.');
      await new Promise((res) => setTimeout(res, 3000));
    }
    setStep('done');
    tell("It's still going. I'll keep checking. You can ask me again in a few minutes.");
  };

  const send = async (method: string, voiceJob?: string) => {
    if (!review) return;
    // When the face check is switched on, Kin also checks your face before money moves.
    let faceJob: string | undefined;
    if (useSight.getState().status?.face) {
      setStep('prove');
      const job = await faceCheck(`send ${naira(review.amount)} to ${review.name}`);
      if (!job) {
        setStep('review');
        return tell("The face check didn't pass, so nothing was sent. You can try again.");
      }
      faceJob = job;
    }
    // A family voice that woke Kin can chat and play, but never send money.
    if (speakerRole() === 'family' && !mayDo('family', 'money')) {
      setStep('review');
      return tell('Only the owner of this phone can send money. Nothing was sent.');
    }
    // Safety lock: a big send waits for the trusted person's yes, by text message.
    const ask = await careApi.askSecondYes(review.token).catch((e) => (e instanceof ApiError && e.message === 'sms_not_ready' ? { needed: true, id: undefined } : null));
    if (ask?.needed) {
      if (!ask.id) {
        setStep('review');
        return tell('Your safety lock needs a yes from your trusted person, but texting is not switched on yet. Nothing was sent.');
      }
      if (ask.status !== 'yes') {
        setStep('secondYes');
        tell(`This is above your safety lock, so I sent a text to ${ask.trusted ?? 'your trusted person'}. I will send the money when they say yes.`);
        const res = await waitForSecondYes(ask.id, 15, (i) => i > 0 && i % 24 === 0 && speak('Still waiting for their yes.'));
        if (res !== 'yes') {
          setStep('done');
          return tell(res === 'no' ? 'They said no, so nothing was sent. You can call them to talk about it.' : 'They did not answer in time, so nothing was sent. You can try again later.');
        }
        buzz('ok');
        await speakAndWait('They said yes.');
      }
    }
    setStep('sending');
    tell('Sending now. Please wait.');
    try {
      const r = await sightApi.send(review.token, { method, faceJob, voiceJob });
      if (r.ref) refRef.current = r.ref;
      if (r.status === 'waiting' && r.payUrl) {
        speak('A card page will open. Ask someone you trust if you need help with it the first time.');
        await WebBrowser.openAuthSessionAsync(r.payUrl, 'kin://sight/money');
      }
      if (r.status === 'failed') {
        setStep('done');
        return tell('It did not go through, and nothing was sent.');
      }
      if (refRef.current) await poll(refRef.current);
    } catch (e) {
      const code = e instanceof ApiError ? e.message : '';
      setStep('review');
      tell(code === 'second_yes_needed' ? 'Your safety lock needs your trusted person to say yes first. Nothing was sent.' : code === 'expired' ? 'That took too long, so I stopped it to keep you safe. Please check it again.' : code === 'face_check_needed' ? 'Kin needs a face check first.' : "I couldn't send it. Nothing was taken.");
    }
  };

  const byVoice = async () => {
    setStep('prove');
    await speakAndWait(`${CHECK_LINE} Start after the beep.`);
    buzz('tap');
    try {
      const r = await voiceCheck();
      if (r.pass && r.job) return send('voice', r.job);
      setStep('review');
      tell(lockWords("That didn't sound like you, so nothing was sent. Try again somewhere quiet, or use your fingerprint."));
    } catch {
      setStep('review');
      tell("I couldn't hear you. Please try again.");
    }
  };

  const prove = async () => {
    setStep('prove');
    const r = await proveItsYou(`Send ${naira(review?.amount ?? 0)} to ${review?.name ?? ''}`);
    if (r.ok && r.method) return send(r.method);
    if (r.method === 'rhythm') return tell('Tap your secret rhythm on the big pad, then tap Done.');
    setStep('review');
    tell(lockWords('I need your fingerprint or your secret tap rhythm before I can send money. You can set a rhythm in Kin Sight settings.'));
  };

  const listen = useListen((said) => {
    if (step === 'bank') {
      setQ(said);
      const hit = banks.find((b) => b.name.toLowerCase().includes(said.toLowerCase().replace(/ bank$/, '').trim()));
      if (hit) pickBank(hit);
      else tell(`I heard ${said}. Please say the bank name again, or pick from the list.`);
    } else if (step === 'account') {
      const d = spokenDigits(said);
      setAccount(d.slice(0, 10));
      if (d.length === 10) {
        setStep('amount');
        tell(`${d.split('').join(' ')}. How much?`);
      } else tell(`I heard ${d.length} digits. Account numbers have 10. Please say it again.`);
    } else if (step === 'amount') {
      const n = spokenAmount(said);
      setAmount(String(n || ''));
      if (n) toReview(n);
      else tell('Please say the amount again, like five thousand naira.');
    } else if (step === 'review') {
      if (/\b(yes|send|correct|right|oui|ja|sí)\b/i.test(said)) prove();
      else if (/\b(no|stop|cancel|wrong)\b/i.test(said)) router.back();
      else if (/\bvoice\b/i.test(said) && useSight.getState().profile?.hasVoice) byVoice();
    }
  });

  const talk = step === 'bank' || step === 'account' || step === 'amount' || step === 'review';

  return (
    <Screen footer={talk ? <Button icon="mic" label={listen.listening ? t('Listening… tap when done') : t('Tap and talk')} onPress={() => (listen.listening ? listen.stop() : listen.start())} /> : undefined}>
      <Header title={t('Send money')} />
      {msg ? (
        <Card>
          <Text v="titleM">{msg}</Text>
        </Card>
      ) : null}
      <View style={{ gap: 12, marginTop: 12 }}>
        {step === 'bank' ? (
          <>
            <Input label={t('Bank')} value={q} onChangeText={setQ} icon="search" />
            {matches.map((b) => (
              <Row key={b.code} icon="wallet" title={b.name} right="chev" onPress={() => pickBank(b)} />
            ))}
          </>
        ) : null}
        {step === 'account' ? (
          <>
            <Text color="textSecondary">{bank?.name}</Text>
            <Input label={t('Account number')} value={account} onChangeText={(v) => setAccount(v.replace(/\D/g, '').slice(0, 10))} keyboardType="number-pad" icon="wallet" autoFocus />
            <Button
              label={t('next')}
              disabled={account.length !== 10}
              onPress={() => {
                setStep('amount');
                tell('How much?');
              }}
            />
          </>
        ) : null}
        {step === 'amount' ? (
          <>
            <Input label={t('Amount in naira')} value={amount} onChangeText={(v) => setAmount(v.replace(/\D/g, ''))} keyboardType="number-pad" icon="wallet" autoFocus />
            <Button label={t('Check it')} disabled={!Number(amount) || busy} onPress={() => toReview()} />
          </>
        ) : null}
        {busy ? <ActivityIndicator /> : null}
        {(step === 'review' || step === 'prove') && review ? (
          <>
            <Card>
              <Text v="titleL">{naira(review.amount)}</Text>
              <Text v="titleM">{review.name}</Text>
              <Text color="textSecondary">
                {review.bankName} · {review.account}
              </Text>
              <Text color="textSecondary">{t('Fee: {fee}', { fee: naira(review.fees.total) })}</Text>
              {review.firstTime ? <Text color="warning">{t('First time sending to this person. Make sure you know them.')}</Text> : null}
            </Card>
            {step === 'prove' && rhythm ? (
              <RhythmPad
                label={t('Tap your secret rhythm here')}
                onDone={(gaps) => {
                  if (rhythmMatches(rhythm, gaps)) send('rhythm');
                  else tell("That rhythm didn't match. Try again.");
                }}
              />
            ) : (
              <>
                <Button icon="check" label={t('Yes, send')} onPress={prove} />
                {useSight.getState().profile?.hasVoice ? <Button v="secondary" icon="mic" label={t('Yes, prove it with my voice')} onPress={byVoice} /> : null}
                <Button v="secondary" label={t('No, stop')} onPress={() => router.back()} />
              </>
            )}
          </>
        ) : null}
        {step === 'sending' ? <ActivityIndicator size="large" /> : null}
        {step === 'secondYes' ? (
          <Card tint="lav">
            <Text v="titleS">{t('Waiting for a second yes')}</Text>
            <Text v="bodyS">{t('Your trusted person got a text. Nothing moves until they say yes.')}</Text>
            <ActivityIndicator style={{ marginTop: 12 }} />
          </Card>
        ) : null}
        {step === 'done' ? <Button label={t('Back to Kin Sight')} onPress={() => router.replace('/sight')} /> : null}
      </View>
    </Screen>
  );
}
