import { useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useListen } from '@/lib/listen';
import { buzz, leaving, readForm, saysNo, saysYes, useTell, whyNot } from '@/lib/sight';
import { formSpeech, formText, parseForm, type FormDoc } from '@/lib/sightDayPure';
import { useSettings } from '@/state/settings';
import { SnapView } from '@/ui/sight/Snap';
import { Button, Card, Dots, Header, Input, KinSays, Row, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Fill a form by voice: Kin reads the paper, asks for each blank, reads everything back, and gives
// you the answers to copy, share, or hand to someone who will write them in.

export default function FormFill() {
  const t = useT();
  const me = useSettings((s) => s.userName);
  const [doc, setDoc] = useState<FormDoc | null>(null);
  const [at, setAt] = useState(0);
  const [stage, setStage] = useState<'photo' | 'ask' | 'check'>('photo');
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const [note, tell] = useTell();
  const docRef = useRef<FormDoc | null>(null);

  useEffect(() => {
    tell(t('Lay the form flat on a table and hold the phone above it, about two hands high. Then tap the middle of the screen.'));
    return leaving;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const keep = (d: FormDoc) => {
    docRef.current = d;
    setDoc(d);
  };

  const question = (d: FormDoc, i: number, before = '') => {
    const f = d.fields[i];
    const guess = !f.value && me && /^(full |first |your )?name$/i.test(f.label) ? me : f.value;
    tell(`${before}${t('Question')} ${i + 1} ${t('of')} ${d.fields.length}. ${f.ask}${guess ? ` ${t('I have')}: ${guess}. ${t('Say yes to keep it, or say the new answer.')}` : ''}`);
  };

  const onPicture = async (b64: string) => {
    setBusy(true);
    tell(t('Reading the form.'));
    try {
      const f = parseForm(await readForm(b64));
      if (!f) return tell(t('I could not find a form in that picture. Lift the phone a little higher so the whole page fits, and try again.'));
      keep(f);
      setAt(0);
      setStage('ask');
      buzz('ok');
      question(f, 0, `${f.title}. ${f.about} ${t('Say skip to leave one blank, or go back to change the last one.')} `);
    } catch (e) {
      tell(whyNot(e));
    } finally {
      setBusy(false);
    }
  };

  const readBack = (d: FormDoc) => {
    setStage('check');
    tell(`${t('That is all. Here is the whole form.')} ${formSpeech(d)} ${t('To change one, say its name and the new answer, like: phone number is 0803. Or copy it with the button.')}`);
  };

  const answer = (words: string) => {
    const d = docRef.current;
    if (!d || !words.trim()) return;
    setTyped('');
    if (stage === 'check') {
      const low = words.toLowerCase();
      const i = d.fields.findIndex((f) => low.includes(f.label.toLowerCase()));
      const m = /\b(?:is|to|should be)\s+(.+)$/i.exec(words);
      if (i < 0 || !m) return tell(t('Say the name of the blank and the new answer, like: address is 5 Allen Avenue.'));
      const fields = d.fields.map((f, j) => (j === i ? { ...f, value: m[1].trim() } : f));
      keep({ ...d, fields });
      buzz('ok');
      return tell(`${d.fields[i].label}: ${m[1].trim()}.`);
    }
    if (/^(go )?back$|^previous$/i.test(words.trim()) && at > 0) {
      setAt(at - 1);
      return question(d, at - 1);
    }
    const f = d.fields[at];
    const auto = !f.value && me && /^(full |first |your )?name$/i.test(f.label) ? me : f.value;
    const skip = /^(skip|leave (it|this)( blank)?|next|nothing)$/i.test(words.trim()) || (auto && saysNo(words) && words.trim().split(/\s+/).length < 3);
    const value = skip ? undefined : auto && saysYes(words) && words.trim().split(/\s+/).length < 3 ? auto : words.trim();
    const next = { ...d, fields: d.fields.map((x, j) => (j === at ? { ...x, value } : x)) };
    keep(next);
    buzz('ok');
    if (at + 1 >= d.fields.length) return readBack(next);
    setAt(at + 1);
    question(next, at + 1, value ? `${value}. ` : '');
  };

  const listen = useListen(answer);

  if (stage === 'photo' || !doc)
    return (
      <Screen>
        <Header eyebrow={t('Fill a form')} title={t('Show me the form')} />
        <SnapView label={t('Take a picture of the form')} busy={busy} onPicture={(p) => onPicture(p.b64)} />
        {note ? <KinSays text={note} mood={busy ? 'thinking' : 'happy'} /> : null}
      </Screen>
    );

  return (
    <Screen footer={<Button icon="mic" label={listen.listening ? t('Listening… tap when done') : stage === 'ask' ? t('Tap and answer') : t('Change something')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />}>
      <Header eyebrow={doc.title} title={stage === 'ask' ? doc.fields[at].label : t('Your answers')} />
      {stage === 'ask' && doc.fields.length <= 12 ? <Dots cur={at + 1} total={doc.fields.length} /> : null}
      <KinSays text={note} mood={listen.listening ? 'listening' : 'happy'} />
      {stage === 'ask' ? (
        <>
          <Input label={t('Or type it')} value={typed} onChangeText={setTyped} onSubmitEditing={() => answer(typed)} returnKeyType="next" />
          <Button v="ghost" label={t('Skip this one')} onPress={() => answer('skip')} />
        </>
      ) : (
        <>
          <Button icon="volume" label={t('Read it all to me')} direct onPress={() => tell(formSpeech(doc))} />
          <Button v="secondary" icon="copy" label={t('Copy my answers')} onPress={() => Clipboard.setStringAsync(formText(doc)).then(() => tell(t('Copied. You can paste it in a message.')))} />
          <Button v="secondary" icon="send" label={t('Share my answers')} onPress={() => Share.share({ message: formText(doc) }).catch(() => {})} />
          <Card>
            <Text v="bodyS" color="muted">{t('Kin cannot write on paper. Show this screen to the person filling it in, or read it to them.')}</Text>
          </Card>
          {doc.fields.map((f, i) => (
            <Row key={`${f.label}${i}`} title={f.label} sub={f.value || t('Left blank')} onPress={() => { setAt(i); setStage('ask'); question(doc, i); }} />
          ))}
        </>
      )}
    </Screen>
  );
}
