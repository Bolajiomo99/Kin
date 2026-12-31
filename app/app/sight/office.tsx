import { useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useListen } from '@/lib/listen';
import { buzz, leaving, useTell, whyNot } from '@/lib/sight';
import { mailToSay, senderName } from '@/lib/officePure';
import { quickAsk } from '@/brain/agent';
import { listEvents } from '@/services/calendar';
import { readMail, searchMail, type MailSummary } from '@/services/gmail';
import { linkGoogle, useGoogle } from '@/services/google';
import { useLessons } from '@/state/lessons';
import { useTasks } from '@/state/tasks';
import { Button, Header, KinSays, Label, Option, Row, Screen } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Office work by voice: hear new email and today's plan, and write a letter by talking.
// Reading needs no credits. Sending email goes through Kin's chat, which asks for a yes first.

const clock = (iso: string | number) => new Date(iso).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' });

export default function Office() {
  const t = useT();
  const { said } = useLocalSearchParams<{ said?: string }>();
  const linked = useGoogle((s) => s.linked);
  const [mode, setMode] = useState<'home' | 'letter'>('home');
  const [mails, setMails] = useState<MailSummary[]>([]);
  const [letter, setLetter] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, tell] = useTell();

  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await job();
    } catch (e) {
      // Google can end the sign-in by itself, and trying again would not help.
      tell(!useGoogle.getState().linked && linked ? t('Google signed Kin out. Press Connect Google to sign in again.') : whyNot(e));
    } finally {
      setBusy(false);
    }
  };

  const connect = () =>
    run(async () => {
      const r = await linkGoogle();
      if (r === 'need_account') return router.push('/account/sign-in');
      tell(r === 'ok' ? t('Google is connected. Now I can read your email and your calendar.') : t('Google did not connect. Try again in a moment.'));
    });

  const inbox = () => {
    if (!useGoogle.getState().linked) return tell(t('Connect Google first, so I can read your email. The button is on this page.'));
    return run(async () => {
      tell(t('Checking your email.'));
      const list = await searchMail('in:inbox is:unread', 8);
      setMails(list);
      if (!list.length) return tell(t('No new email.'));
      const lines = list.map((m, i) => `${i + 1}. ${senderName(m.from)}: ${m.subject}.`).join(' ');
      tell(`${list.length} ${list.length === 1 ? t('new email.') : t('new emails.')} ${lines} ${t('To hear one, tap the button at the bottom and say its number.')}`);
    });
  };

  const hearMail = (m: MailSummary) =>
    run(async () => {
      const full = await readMail(m.id);
      tell(`${t('From')} ${senderName(full.from)}. ${full.subject}. ${mailToSay(full.body) || full.snippet}`);
    });

  const day = () =>
    run(async () => {
      const end = new Date();
      end.setHours(23, 59, 59, 999);
      const tasks = useTasks.getState().tasks.filter((x) => !x.done && x.due && x.due >= Date.now() && x.due <= end.getTime());
      let lines = tasks.map((x) => ({ at: x.due!, say: `${x.title}, ${clock(x.due!)}.` }));
      if (useGoogle.getState().linked) {
        const events = await listEvents(new Date().toISOString(), end.toISOString());
        lines = lines.concat(events.map((e) => ({ at: e.allDay ? 0 : Date.parse(e.start), say: `${e.title}, ${e.allDay ? t('all day') : clock(e.start)}${e.location ? `, ${e.location}` : ''}.` })));
      }
      lines.sort((a, b) => a.at - b.at);
      const missing = useGoogle.getState().linked ? '' : ` ${t('Connect Google and I will read your calendar too.')}`;
      tell(`${lines.length ? `${t('Left for today:')} ${lines.map((x) => x.say).join(' ')}` : t('Nothing else is planned for today.')}${missing}`);
    });

  const startLetter = () => {
    setMode('letter');
    setLetter('');
    tell(t('Tap the button at the bottom and say your letter, a little at a time. Say undo to take out the last part.'));
  };

  const polish = () =>
    run(async () => {
      tell(t('Making it neat. One moment.'));
      const neat = await quickAsk([{ type: 'text', text: letter }], {
        system: 'Turn this dictated text into a clear, polite letter. Keep the same language, facts, names and amounts. Add nothing new. Plain text only, no markdown. Reply with the letter alone.',
        maxTokens: 2000,
      });
      if (!neat.trim()) throw new Error('empty');
      setLetter(neat.trim());
      tell(neat.trim());
    });

  const hear = (words: string) => {
    if (mode === 'letter') {
      if (/^(undo|remove that|delete that|take that out)[.!]?$/i.test(words.trim())) {
        const next = letter.split('\n').slice(0, -1).join('\n');
        setLetter(next);
        return tell(next ? t('Taken out.') : t('The letter is empty now.'));
      }
      setLetter((x) => (x ? `${x}\n${words}` : words));
      buzz('ok');
      return tell(`${words}. ${t('Say more, or press Read it to me.')}`);
    }
    if (/\bletter\b/i.test(words)) return startLetter();
    if (/\b(today|calendar|day|plan|meeting)/i.test(words)) return void day();
    const n = Number(/\b([1-8])\b/.exec(words)?.[1] ?? ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'].findIndex((w) => new RegExp(`\\b${w}\\b`, 'i').test(words)) + 1);
    if (mails.length && n) return mails[n - 1] ? void hearMail(mails[n - 1]) : tell(t('There is no email with that number.'));
    if (/\b(e-?mails?|inbox|messages?)\b/i.test(words)) return void inbox();
    tell(t('Say: my new email, my day, or write a letter.'));
  };

  const ran = useRef(false);
  useEffect(() => {
    if (!ran.current) {
      ran.current = true;
      if (said && /letter|today|calendar|day|plan|meeting|mail|inbox/i.test(said)) hear(said);
      else tell(t('Office work. Say: my new email, my day, or write a letter.'));
    }
    return leaving;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const listen = useListen(hear);
  const mic = (label: string) => <Button icon="mic" label={listen.listening ? t('Listening… tap when done') : label} disabled={busy} onPress={() => (listen.listening ? listen.stop() : listen.start())} />;

  if (mode === 'letter')
    return (
      <Screen footer={mic(t('Tap and say your letter'))}>
        <Header eyebrow={t('Office work')} title={t('Write a letter')} />
        {note ? <KinSays text={note} mood={busy ? 'thinking' : listen.listening ? 'listening' : 'happy'} /> : null}
        {letter ? (
          <>
            <Button icon="volume" label={t('Read it to me')} direct onPress={() => tell(letter)} />
            <Button v="secondary" icon="star" label={t('Make it neat')} disabled={busy} onPress={polish} />
            <Button v="secondary" icon="send" label={t('Share it')} onPress={() => Share.share({ message: letter }).catch(() => {})} />
            <Button v="secondary" icon="copy" label={t('Copy it')} onPress={() => Clipboard.setStringAsync(letter).then(() => tell(t('Copied. You can paste it in a message.')))} />
            <Button v="secondary" icon="note" label={t('Keep it in my notes')} onPress={() => (useLessons.getState().add(`${t('Letter')}: ${letter.split(/\s+/).slice(0, 5).join(' ')}`, letter), tell(t('Saved. You will find it in Study with Kin.')))} />
          </>
        ) : null}
        <Button v="ghost" icon="check" label={t('Finished')} onPress={() => (setMode('home'), tell(t('Okay.')))} />
      </Screen>
    );

  return (
    <Screen footer={mic(t('Tap and talk'))}>
      <Header eyebrow={t('Every day')} title={t('Office work')} />
      {note ? <KinSays text={note} mood={busy ? 'thinking' : 'happy'} /> : null}
      <Option icon="mail" tint="sky" title={t('My new email')} sub={t('Who wrote, and what they said')} onPress={() => void inbox()} />
      <Option icon="cal" tint="gold" title={t('My day')} sub={t('Meetings and reminders left for today')} onPress={() => void day()} />
      <Option icon="note" tint="mint" title={t('Write a letter')} sub={t('Say it, hear it back, then share it')} onPress={startLetter} />
      <Option icon="send" tint="peach" title={t('Send an email')} sub={t('Kin reads it back and waits for your yes')} onPress={() => tell(t('Hold the button at the bottom of any page and say who it is for and what to say, like: email Ada that I will be late. I read it back, and send it only when you say yes. This needs Kin credits.'))} />
      {!linked ? <Button v="secondary" icon="user" label={t('Connect Google')} disabled={busy} onPress={connect} /> : null}
      {mails.length ? <Label>{t('New email')}</Label> : null}
      {mails.map((m, i) => (
        <Row key={m.id} icon="mail" iconColor="sky" title={`${i + 1}. ${senderName(m.from)}`} sub={m.subject} onPress={() => void hearMail(m)} />
      ))}
    </Screen>
  );
}
