import { useState } from 'react';
import { View } from 'react-native';
import { ApiError } from '@/lib/api';
import { buzz, proveItsYou, speak, useSight, whyNot, lockWords } from '@/lib/sight';
import { careApi, naira } from '@/lib/care';
import { useMoney } from '@/state/money';
import { Button, Card, Chip, Header, Input, KinSays, Label, Screen, Steps, Text, Toggle } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Safety lock (design M5): sends above your limit need a yes from someone you trust, by text.
// Making it stricter works at once; loosening it waits a day and tells your trusted person,
// so nobody can rush you into turning it off.

const LIMITS = [10_000, 30_000, 50_000, 100_000, 250_000];

export default function SafetyLock() {
  const t = useT();
  const s = useMoney((x) => x.summary);
  const load = useMoney((x) => x.load);
  const people = useSight((x) => x.profile?.caregivers ?? []);
  const lock = s?.lock;
  const [on, setOn] = useState(lock?.on ?? false);
  const [above, setAbove] = useState(lock?.above ?? 30_000);
  const [tName, setTName] = useState(lock?.trusted?.name ?? people[0]?.name ?? '');
  const [tPhone, setTPhone] = useState(lock?.trusted?.phone ?? people[0]?.phone ?? '');
  const [note, setNote] = useState('');

  const tell = (x: string) => {
    setNote(x);
    speak(x);
  };

  const save = async () => {
    if (on && (!tName.trim() || !tPhone.trim())) return tell(t('Pick the person who should say yes to big sends.'));
    if (!(await proveItsYou(t('Change your safety lock'))).ok) return tell(lockWords(t('I need your fingerprint or tap rhythm to change the lock.')));
    try {
      const r = await careApi.lock({ on, above, trusted: tPhone.trim() ? { name: tName.trim(), phone: tPhone.trim() } : null });
      await load();
      buzz('ok');
      tell(r.waitsUntil ? `${t('Loosening the lock waits one day, to keep you safe. It changes on')} ${new Date(r.waitsUntil).toLocaleString()}. ${t('I told your trusted person.')}` : on ? `${t('The lock is on. Sends above')} ${naira(above)} ${t('need a yes from')} ${tName}.` : t('Saved.'));
    } catch (e) {
      const code = e instanceof ApiError ? e.message : '';
      tell(code === 'bad_phone' ? t('That phone number does not look right.') : code === 'needs_trusted_person' ? t('Pick the person who should say yes to big sends.') : whyNot(e));
    }
  };

  return (
    <Screen footer={<Button icon="lock" label={t('Save')} onPress={save} />}>
      <Header eyebrow={t('Money care')} title={t('Safety lock')} />
      <Steps items={[[t('You ask Kin to send a big amount'), '', 'gold'], [t('Your trusted person gets a text'), t('They tap yes or no'), 'lav'], [t('Only then does the money move'), '', 'mint']]} />
      {lock?.pending && lock.pendingAt ? (
        <Card tint="peach">
          <Text v="body">{`${t('A change is waiting until')} ${new Date(lock.pendingAt).toLocaleString()}.`}</Text>
        </Card>
      ) : null}
      {note ? <KinSays text={note} /> : null}
      <Card row>
        <View style={{ flex: 1 }}>
          <Text v="titleS">{t('Lock big sends')}</Text>
          <Text v="bodyS">{t('A second yes for large amounts')}</Text>
        </View>
        <Toggle value={on} onChange={setOn} />
      </Card>
      <Label>{t('Above how much?')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {LIMITS.map((n) => (
          <Chip key={n} label={naira(n)} on={above === n} onPress={() => setAbove(n)} />
        ))}
      </View>
      <Label>{t('Who says yes?')}</Label>
      {people.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {people.map((p) => (
            <Chip
              key={p.phone}
              label={p.name}
              on={tPhone === p.phone}
              onPress={() => {
                setTName(p.name);
                setTPhone(p.phone);
              }}
            />
          ))}
        </View>
      ) : null}
      <Input label={t('Name')} value={tName} onChangeText={setTName} icon="person" />
      <Input label={t('Phone number')} value={tPhone} onChangeText={setTPhone} keyboardType="phone-pad" icon="phone" />
    </Screen>
  );
}
