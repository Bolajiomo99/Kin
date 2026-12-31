import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { ApiError, hasSession } from '@/lib/api';
import { useListen } from '@/lib/listen';
import { buzz, findPerson, readyForSos, saysNo, saysYes, sightApi, speak, spokenDigits, useSight, whyNot, type Caregiver } from '@/lib/sight';
import { Button, Card, Header, Input, Label, Row, Screen } from '@/ui/sight/kit';
import { Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// My people: up to five trusted people Kin texts in an SOS or after a fall, and the
// phone line (USSD or a voice call) for using Kin Sight on a phone with no internet.

export default function People() {
  const t = useT();
  const { caregivers, saveCaregivers, status, profile, load } = useSight();
  const [list, setList] = useState<Caregiver[]>(caregivers);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [linePhone, setLinePhone] = useState(profile?.phone ?? '');
  const [pin, setPin] = useState('');
  const signedIn = hasSession();

  const [heard, setHeard] = useState<Caregiver | null>(null);

  useEffect(() => {
    speak(
      caregivers.length
        ? `${t('My people for S O S')}: ${caregivers.map((c) => c.name).join(', ')}. ${t('To add someone, tap the button at the bottom and say their name.')}`
        : t('You have no one for S O S yet. Tap the button at the bottom and say the name of someone you trust. I will look in your contacts.'),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tell = (line: string) => {
    setMsg(line);
    speak(line);
  };

  // Saved at once: a list that looks right but was never saved is dangerous in an emergency.
  const put = async (next: Caregiver[], done: string) => {
    setList(next);
    try {
      await saveCaregivers(next);
      buzz('ok');
      tell(`${done} ${next.length && !signedIn ? t('Saved on this phone. Sign in too, so Kin can text them even when this phone cannot.') : ''}`);
    } catch (e) {
      tell(e instanceof ApiError && e.message === 'bad_phone' ? t('One of the phone numbers looks wrong. Please check it.') : `${t('Saved on this phone, but not on Kin’s server.')} ${whyNot(e)}`);
    }
    // Ask for location, texts and calls now, not in an emergency.
    if (next.length) await readyForSos();
  };

  const addPerson = async (p: Caregiver) => {
    if (!p.name.trim() || p.phone.replace(/\D/g, '').length < 10) return tell(t('Please give a name and a full phone number.'));
    if (list.length >= 5) return tell(t('You can have up to five people. Remove one first.'));
    const phone = p.phone.replace(/[^\d+]/g, '');
    if (list.some((x) => x.phone.slice(-10) === phone.slice(-10))) return tell(`${p.name} ${t('is already on your list.')}`);
    setName('');
    setPhone('');
    await put([...list, { name: p.name.trim(), phone }], `${p.name} ${t('will be told if you need help.')}`);
  };

  const onSaid = async (said: string) => {
    if (heard) {
      setHeard(null);
      if (saysYes(said)) return addPerson(heard);
      if (saysNo(said)) return tell(t('Okay. Say the name again, or say a phone number.'));
    }
    const digits = spokenDigits(said);
    if (digits.length >= 10) {
      const p = { name: name.trim() || said.replace(/[\d+,.-]/g, ' ').replace(/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine|add|my|number|is|on)\b/gi, ' ').replace(/\s+/g, ' ').trim() || t('My person'), phone: digits };
      setHeard(p);
      return tell(`${p.name}, ${digits.split('').join(' ')}. ${t('Is that right? Say yes or no.')}`);
    }
    const who = said.replace(/^(please |kin )?(add|save|put)\s+(my\s+)?/i, '').replace(/[.!?]+$/, '').trim();
    const c = await findPerson(who);
    if (!c) {
      setName(who);
      return tell(`${t('I could not find')} ${who} ${t('in your contacts. Tap the button again and say their phone number.')}`);
    }
    setHeard(c);
    tell(`${t('I found')} ${c.name}, ${t('number')} ${c.phone.replace(/\D/g, '').split('').join(' ')}. ${t('Add them for S O S? Say yes or no.')}`);
  };
  const listen = useListen((said) => void onSaid(said));

  const linkLine = async () => {
    try {
      await sightApi.linkPhone(linePhone, pin);
      setPin('');
      await load();
      tell(`Linked. On any phone, dial ${status?.ussdCode ?? 'the Kin code'} or call ${status?.voiceNumber ?? 'the Kin line'} from this number and use your PIN.`);
    } catch (e) {
      const code = e instanceof ApiError ? e.message : null;
      tell(code === 'weak_pin' ? 'That PIN is too easy to guess. Use 4 to 6 digits, not all the same and not in a row.' : code === 'phone_taken' ? 'That number is already linked to another Kin account.' : code === 'bad_phone' ? 'That phone number looks wrong.' : whyNot(e));
    }
  };

  return (
    <Screen footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : heard ? t('Tap and say yes or no') : t('Add someone by voice')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header title={t('My people')} />
      {msg ? (
        <Card>
          <Text v="titleM">{msg}</Text>
        </Card>
      ) : null}
      <Label>{t('Who Kin tells in an SOS')}</Label>
      {list.length ? (
        list.map((p, i) => <Row key={`${p.phone}${i}`} icon="user" title={p.name} sub={p.phone} right={<Button v="ghost" label={`${t('Remove')} ${p.name}`} onPress={() => put(list.filter((_, j) => j !== i), `${p.name} ${t('was removed.')}`)} />} />)
      ) : (
        <Text color="textSecondary">{t('No one yet.')}</Text>
      )}
      <View style={{ gap: 10, marginTop: 12 }}>
        <Input label={t('Name')} value={name} onChangeText={setName} icon="user" autoCapitalize="words" />
        <Input label={t('Phone number')} value={phone} onChangeText={setPhone} icon="phone" keyboardType="phone-pad" />
        <Button v="secondary" icon="plus" label={t('Add person')} onPress={() => addPerson({ name, phone })} />
      </View>

      <View style={{ height: 28 }} />
      <Label>{t('Kin on any phone, no internet')}</Label>
      {status?.ussd || status?.voiceLine ? (
        <View style={{ gap: 10 }}>
          <Text color="textSecondary">
            {t('Link your number and pick a secret PIN. Then dial {code} or call {line} from that number to hear your messages, send SOS or check money.', { code: status?.ussdCode ?? '—', line: status?.voiceNumber ?? '—' })}
          </Text>
          {signedIn ? (
            <>
              <Input label={t('Your phone number')} value={linePhone} onChangeText={setLinePhone} icon="phone" keyboardType="phone-pad" />
              <Input label={t('Secret PIN (4 to 6 digits)')} value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 6))} icon="lock" keyboardType="number-pad" secureTextEntry />
              <Button icon="lock" label={profile?.phone ? t('Change the linked number') : t('Link my number')} onPress={linkLine} />
              {profile?.phone ? <Button v="ghost" label={t('Unlink the number')} onPress={() => sightApi.unlinkPhone().then(load).then(() => tell('Unlinked.'))} /> : null}
            </>
          ) : (
            <Button v="secondary" label={t('Sign in to link a number')} onPress={() => router.push('/account/sign-in')} />
          )}
        </View>
      ) : (
        <Text color="textSecondary">{t('The phone line is not switched on yet.')}</Text>
      )}
    </Screen>
  );
}
