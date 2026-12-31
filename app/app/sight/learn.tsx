import { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useListen } from '@/lib/listen';
import { buzz, leaving, look, makeQuiz, speak, useTell, whyNot } from '@/lib/sight';
import { parseQuiz, quizRight, sums, type QuizItem } from '@/lib/sightDayPure';
import { canReadOffline, seeOffline } from '@/lib/reader';
import { useLessons } from '@/state/lessons';
import { SnapView, type Shot } from '@/ui/sight/Snap';
import { Button, Header, KinSays, Label, Option, Row, Screen, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Learning: say notes and hear them back, read a book page by page into a lesson, and be
// quizzed out loud on any topic, on your own notes, or on sums with no internet.

type Mode = 'home' | 'note' | 'page' | 'lesson' | 'topic' | 'quiz';

export default function Learn() {
  const t = useT();
  const { said } = useLocalSearchParams<{ said?: string }>();
  const { lessons, add, append, remove } = useLessons();
  const [mode, setMode] = useState<Mode>('home');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, tell] = useTell();
  const quiz = useRef<{ items: QuizItem[]; at: number; right: number }>({ items: [], at: 0, right: 0 });
  const lesson = lessons.find((l) => l.id === open) ?? null;

  const begin = (items: QuizItem[], intro: string) => {
    if (!items.length) return tell(t('I could not make a quiz from that. Try another topic.'));
    quiz.current = { items, at: 0, right: 0 };
    setMode('quiz');
    tell(`${intro} ${t('Question 1')}. ${items[0].q}`);
  };

  const quizOn = async (topic: string, notes = '') => {
    setBusy(true);
    tell(t('Making your quiz. One moment.'));
    try {
      begin(parseQuiz(await makeQuiz(topic, notes)), notes ? t('Five questions from your notes.') : `${t('Five questions on')} ${topic}.`);
    } catch (e) {
      const why = whyNot(e);
      tell(`${why} ${t('You can still practise sums with no internet.')}`);
      setMode('home');
    } finally {
      setBusy(false);
    }
  };

  const answer = (words: string) => {
    const q = quiz.current;
    const item = q.items[q.at];
    if (!item) return;
    if (/^(repeat|again|say (it|that) again|come again)$/i.test(words.trim())) return tell(item.q);
    const ok = quizRight(words, item.a);
    buzz(ok ? 'ok' : 'warn');
    if (ok) q.right += 1;
    q.at += 1;
    const next = q.items[q.at];
    const mark = ok ? `${t('Correct!')} ${item.why}` : `${t('Not quite. The answer is')} ${item.a}. ${item.why}`;
    if (next) return tell(`${mark} ${t('Question')} ${q.at + 1}. ${next.q}`);
    setMode('home');
    tell(`${mark} ${t('That is the end. You got')} ${q.right} ${t('out of')} ${q.items.length}. ${t('Well done for practising.')}`);
  };

  const hear = (words: string) => {
    if (mode === 'quiz') return answer(words);
    if (mode === 'note') {
      const l = open ? null : add(words.split(/\s+/).slice(0, 6).join(' '), words);
      if (open) append(open, words);
      else setOpen(l!.id);
      buzz('ok');
      return tell(t('Saved. Say more to add to it, or press Finished.'));
    }
    if (mode === 'topic') return void quizOn(words);
    if (/\b(sum|maths?|times table|arithmetic)/i.test(words)) return begin(sums(5), t('Five sums.'));
    const topic = /\b(?:quiz me|teach me|test me|exam|learn|study)\b\s*(?:on|about|in|for)?\s*(.*)$/i.exec(words)?.[1]?.replace(/[?.!]+$/, '').trim();
    if (topic) return void quizOn(topic);
    const hit = lessons.find((l) => words.toLowerCase().includes(l.title.toLowerCase()));
    if (hit) return openLesson(hit.id);
    tell(t('Say quiz me on a topic, or pick: say a note, read a book page, or practise sums.'));
  };

  const openLesson = (id: string) => {
    const l = useLessons.getState().lessons.find((x) => x.id === id);
    if (!l) return;
    setOpen(id);
    setMode('lesson');
    tell(`${l.title}. ${l.text}`);
  };

  const onPage = async (p: Shot) => {
    setBusy(true);
    tell(t('Reading the page.'));
    try {
      const text = canReadOffline() ? await seeOffline('read', p.uri).then((r) => r?.text ?? look('read', p.b64), () => look('read', p.b64)) : await look('read', p.b64);
      if (!text) throw new Error('empty');
      if (open) append(open, text);
      else setOpen(add(`${t('Book')} ${new Date().toLocaleDateString('en-NG', { day: 'numeric', month: 'long' })}`, text).id);
      buzz('ok');
      tell(`${text} ${t('Page saved. Turn the page and tap again for the next one.')}`);
    } catch (e) {
      tell(whyNot(e));
    } finally {
      setBusy(false);
    }
  };

  const ran = useRef(false);
  useEffect(() => {
    if (!ran.current) {
      ran.current = true;
      if (said && /\b(quiz|teach|exam|study|sums?|test me)\b/i.test(said)) hear(said);
      else tell(t('Learning. Say quiz me on any topic, save a note with your voice, or read a book page by page.'));
    }
    return leaving;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const listen = useListen(hear);
  const home = () => {
    setMode('home');
    setOpen(null);
    tell(t('Okay.'));
  };
  const mic = (label: string) => <Button icon="mic" label={listen.listening ? t('Listening… tap when done') : label} disabled={busy} onPress={() => (listen.listening ? listen.stop() : listen.start())} />;

  if (mode === 'page')
    return (
      <Screen>
        <Header eyebrow={t('Learning')} title={t('Read a book')} />
        <SnapView label={t('Take a picture of the page')} busy={busy} onPicture={onPage} />
        {note ? <KinSays text={note} mood={busy ? 'thinking' : 'happy'} /> : null}
        <Button v="secondary" icon="check" label={t('Finished')} onPress={home} />
      </Screen>
    );

  if (mode !== 'home')
    return (
      <Screen footer={mic(mode === 'quiz' ? t('Tap and answer') : mode === 'topic' ? t('Tap and say the topic') : mode === 'lesson' ? t('Tap and talk') : t('Tap and say your note'))}>
        <Header eyebrow={t('Learning')} title={mode === 'quiz' ? t('Quiz') : mode === 'topic' ? t('What should I ask about?') : mode === 'note' ? t('Your note') : (lesson?.title ?? t('Lesson'))} />
        {note ? <KinSays text={note} mood={busy ? 'thinking' : listen.listening ? 'listening' : 'happy'} /> : null}
        {mode === 'quiz' ? <Button v="secondary" icon="volume" label={t('Say the question again')} direct onPress={() => speak(quiz.current.items[quiz.current.at]?.q ?? '')} /> : null}
        {mode === 'lesson' && lesson ? (
          <>
            <Button icon="volume" label={t('Read it again')} direct onPress={() => tell(`${lesson.title}. ${lesson.text}`)} />
            <Button v="secondary" icon="ask" label={t('Quiz me on this')} disabled={busy} onPress={() => quizOn(lesson.title, lesson.text)} />
            <Button v="secondary" icon="mic" label={t('Add to it')} onPress={() => (setMode('note'), tell(t('Tap the button at the bottom and say what to add.')))} />
            <Button v="ghost" icon="trash" label={t('Delete this lesson')} onPress={() => (remove(lesson.id), setMode('home'), setOpen(null), tell(t('Deleted.')))} />
          </>
        ) : null}
        <Button v="ghost" icon="check" label={t('Finished')} onPress={home} />
      </Screen>
    );

  return (
    <Screen footer={mic(t('Tap and talk'))}>
      <Header eyebrow={t('Learning')} title={t('Study with Kin')} />
      {note ? <KinSays text={note} /> : null}
      <Option icon="ask" tint="gold" title={t('Quiz me')} sub={t('Any topic, for school or exams')} onPress={() => (setMode('topic'), tell(t('What should I ask you about? Say a topic, like photosynthesis, or Nigerian history.')))} />
      <Option icon="book" tint="sky" title={t('Read a book')} sub={t('Page by page, saved so you can hear it again')} onPress={() => (setOpen(null), setMode('page'), tell(t('Open the book flat. Hold the phone two hands above the page and tap the middle of the screen.')))} />
      <Option icon="note" tint="mint" title={t('Say a note')} sub={t('Kin writes it down and reads it back')} onPress={() => (setOpen(null), setMode('note'), tell(t('Tap the button at the bottom and say your note.')))} />
      <Option icon="hash" tint="peach" title={t('Practise sums')} sub={t('Works with no internet')} onPress={() => begin(sums(5), t('Five sums.'))} />
      {lessons.length ? <Label>{t('My lessons')}</Label> : <Text color="muted">{t('Your saved notes and book pages will be here.')}</Text>}
      {lessons.map((l) => (
        <Row key={l.id} icon="book" iconColor="sky" title={l.title} sub={new Date(l.at).toLocaleDateString('en-NG', { day: 'numeric', month: 'long' })} right="chev" onPress={() => openLesson(l.id)} />
      ))}
    </Screen>
  );
}
