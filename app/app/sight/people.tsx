import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { ApiError, hasSession } from '@/lib/api';
import { sightApi, speak, useSight, type Caregiver } from '@/lib/sight';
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

  useEffect(() => {
    speak(`My people. You have ${caregivers.length || 'no'} ${caregivers.length === 1 ? 'person' : 'people'} for SOS. Someone you trust can add or remove them here.`);
  }, [caregivers.length]);

  const tell = (line: string) => {
    setMsg(line);
    speak(line);
  };

  const add = () => {
    if (!name.trim() || phone.replace(/\D/g, '').length < 10) return tell('Please type a name and a full phone number.');
    if (list.length >= 5) return tell('You can have up to five people.');
    setList([...list, { name: name.trim(), phone: phone.trim() }]);
    setName('');
    setPhone('');
  };

  const save = async () => {
    try {
      await saveCaregivers(list);
      tell(signedIn ? 'Saved. Kin will text these people if you need help.' : 'Saved on this phone. Sign in so Kin can text them even when your phone cannot.');
    } catch (e) {
      tell(e instanceof ApiError && e.message === 'bad_phone' ? 'One of the phone numbers looks wrong. Please check it.' : "I couldn't save that. Try again.");
    }
  };

  const linkLine = async () => {
    try {
      await sightApi.linkPhone(linePhone, pin);
      setPin('');
      await load();
      tell(`Linked. On any phone, dial ${status?.ussdCode ?? 'the Kin code'} or call ${status?.voiceNumber ?? 'the Kin line'} from this number and use your PIN.`);
    } catch (e) {
      const code = e instanceof ApiError ? e.message : null;
      tell(code === 'weak_pin' ? 'That PIN is too easy to guess. Use 4 to 6 digits, not all the same and not in a row.' : code === 'phone_taken' ? 'That number is already linked to another Kin account.' : code === 'bad_phone' ? 'That phone number looks wrong.' : "I couldn't link it. Try again.");
    }
  };

  return (
    <Screen>
      <Header title={t('My people')} />
      {msg ? (
        <Card>
          <Text v="titleM">{msg}</Text>
        </Card>
      ) : null}
      <Label>{t('Who Kin tells in an SOS')}</Label>
      {list.length ? (
        list.map((p, i) => <Row key={`${p.phone}${i}`} icon="user" title={p.name} sub={p.phone} right={<Button v="ghost" label={t('Remove')} onPress={() => setList(list.filter((_, j) => j !== i))} />} />)
      ) : (
        <Text color="textSecondary">{t('No one yet.')}</Text>
      )}
      <View style={{ gap: 10, marginTop: 12 }}>
        <Input label={t('Name')} value={name} onChangeText={setName} icon="user" autoCapitalize="words" />
        <Input label={t('Phone number')} value={phone} onChangeText={setPhone} icon="phone" keyboardType="phone-pad" />
        <Button v="secondary" icon="plus" label={t('Add person')} onPress={add} />
        <Button icon="check" label={t('Save my people')} onPress={save} />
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
        <Text color="textSecondary">{t('The phone line is coming soon.')}</Text>
      )}
    </Screen>
  );
}
