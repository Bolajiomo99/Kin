import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';
import { leaving, ring, useSight, useTell } from '@/lib/sight';
import { Button, Header, KinSays, Label, Row, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// A real person who can see: Kin's own volunteers when there are some, someone you know, or
// Be My Eyes, a free app where sighted volunteers answer video calls.

const BE_MY_EYES = Platform.OS === 'ios' ? 'https://apps.apple.com/app/id905177575' : 'https://play.google.com/store/apps/details?id=com.bemyeyes.bemyeyes';

export default function Volunteer() {
  const t = useT();
  const v = useSight((s) => s.status?.volunteer);
  const people = useSight((s) => s.caregivers);
  const [note, tell] = useTell();
  const ours = !!(v?.phone || v?.link);

  useEffect(() => {
    tell(
      ours
        ? t('Talk to a real person who can see. Touch the first button to call a volunteer.')
        : t('Kin does not have its own volunteers yet. You can call someone you trust, or open Be My Eyes, a free app where volunteers look through your camera.'),
    );
    return leaving;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ours]);

  const call = async (phone: string) => {
    if (!(await ring(phone))) tell(t('The phone app is open with the number ready. Press the call button.'));
  };

  return (
    <Screen>
      <Header eyebrow={t('Help')} title={t('Talk to a person')} />
      <KinSays text={note} />
      {ours ? <Button icon="phone" label={t('Call a volunteer')} onPress={() => (v!.phone ? call(v!.phone) : Linking.openURL(v!.link!).catch(() => tell(t('I could not open it.'))))} /> : null}
      <Button v={ours ? 'secondary' : 'primary'} icon="eye" label={t('Open Be My Eyes')} hint={t('A separate free app, not made by Kin')} onPress={() => Linking.openURL(BE_MY_EYES).catch(() => tell(t('I could not open the app store on this phone.')))} />
      {people.length ? <Label>{t('My people')}</Label> : null}
      {people.map((p) => (
        <Row key={p.phone} icon="phone" iconColor="mint" title={`${t('Call')} ${p.name}`} sub={p.phone} onPress={() => call(p.phone)} />
      ))}
    </Screen>
  );
}
