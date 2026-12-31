import { useEffect, useRef, useState } from 'react';
import { router, usePathname } from 'expo-router';
import { brainRoute } from '@/brain/agent';
import { freeAnswer } from '@/brain/free';
import { formatLocale, tNow } from '@/i18n';
import { useChat } from '@/state/chat';
import { useSettings } from '@/state/settings';
import { useTasks } from '@/state/tasks';
import { hasSession } from './api';
import { useLaptop, type Job } from './laptop';
import { laptopWish } from './laptopWish';
import { useListen } from './listen';
import { phoneLocked, unlockPhone } from './lock';
import { openWhenLocked } from './lockPure';
import { explain, findPerson, quickWish, quiet, ring, routeWish, sayAgain, saysNo, saysYes, speak, useSight } from './sight';
import { spokenReminder } from './sightDayPure';

// Talking to Kin from any Kin Sight screen: open a screen, call someone, set a reminder, answer a
// question, or do a real job (email, messages, calendar) with a spoken yes before anything is sent.

/** Something waiting for a spoken yes, like calling a contact. */
let pending: { yes: () => Promise<string | void>; no: string } | null = null;

const HELP =
  'Hold the button at the bottom and say things like: read this letter. How much money is this? Take me to the nearest pharmacy. Did I take my medicine? I sold two loaves for one thousand. Call Mama. Remind me to pray at 6. Is this message a scam? Read my email. Or say: go back, say that again, stop, or S O S.';

export async function answerWish(said: string, path: string, show: (line: string) => void): Promise<void> {
  const tell = (line: string) => {
    show(line);
    speak(line);
  };
  /** On a locked phone, private things wait for the phone's own unlock. */
  const mayI = async () => {
    if (!phoneLocked()) return true;
    tell(tNow('That is private, so unlock the phone first. Use your finger, your face or your PIN.'));
    if (await unlockPhone()) return true;
    tell(tNow('The phone is still locked, so I left that alone. I can still get help: say S O S.'));
    return false;
  };
  const open = async (pathname: string, params?: Record<string, string>) => {
    if (!openWhenLocked(pathname) && !(await mayI())) return;
    show('');
    const to = { pathname: pathname as never, params };
    // Asking for the screen you're on (another camera mode, another place) swaps it instead of stacking a second one.
    if (path === pathname) router.replace(to);
    else router.push(to);
  };

  // An emergency beats everything, even a question that is waiting for an answer.
  const place = routeWish(said);
  if (place && 'pathname' in place && place.pathname === '/sight/sos') return open(place.pathname, place.params);

  const waiting = [...useChat.getState().items].reverse().find((x) => x.kind === 'approval' && x.answer === null);
  if (useChat.getState().busy && waiting) {
    if (saysNo(said)) useChat.getState().answer(waiting.id, false);
    else if (saysYes(said)) useChat.getState().answer(waiting.id, true);
    else tell(tNow('Please say yes or no.'));
    return;
  }
  if (pending) {
    const p = pending;
    pending = null;
    if (saysYes(said)) {
      const line = await p.yes();
      if (line) tell(line);
      return;
    }
    if (saysNo(said)) return tell(p.no);
    // Anything else is a new wish, and the old question is dropped.
  }

  const quick = quickWish(said);
  if (quick === 'back') {
    quiet();
    if (!(await mayI())) return;
    return router.canGoBack() ? router.back() : router.replace('/sight');
  }
  if (quick === 'home') return (await mayI()) ? router.dismissTo('/sight') : undefined;
  // What Kin said last may have been private.
  if (quick === 'again') return (await mayI()) ? sayAgain() : undefined;
  if (quick === 'stop') {
    useChat.getState().stop();
    return quiet();
  }
  if (quick === 'help') return tell(tNow(HELP));
  if (quick === 'time' || quick === 'date') {
    const lang = useSettings.getState().language;
    return tell((await freeAnswer(quick === 'time' ? 'what time is it' : 'what day is it', { lang, t: tNow, locale: formatLocale[lang] })).text);
  }
  if (quick && typeof quick === 'object' && 'remind' in quick && !(place && 'pathname' in place && place.pathname === '/sight/pills')) {
    const r = spokenReminder(quick.remind);
    if (r.due) {
      const task = await useTasks.getState().add({ title: r.title, due: r.due, by: 'you' });
      const when = new Date(r.due).toLocaleString('en-NG', { weekday: 'long', hour: 'numeric', minute: '2-digit' });
      return tell(task.notifId ? tNow('Okay. I will remind you: {what}, {when}.', { what: r.title, when }) : tNow('I saved it, but notifications are off, so I cannot remind you out loud. Please allow notifications for Kin in your phone settings.'));
    }
    return tell(tNow('When? Say it again with a time, like: remind me to buy bread at 5 in the evening.'));
  }
  if (quick && typeof quick === 'object' && 'call' in quick) {
    const want = quick.call.toLowerCase();
    const digits = want.replace(/[\s-]/g, '');
    const mine = useSight.getState().caregivers.find((c) => c.name.toLowerCase().includes(want) || want.includes(c.name.toLowerCase()));
    // The person's own SOS people can always be called; the rest of the contacts are private.
    if (!mine && !/^\+?\d{3,15}$/.test(digits) && !(await mayI())) return;
    const who = mine ? { name: mine.name, phone: mine.phone } : /^\+?\d{3,15}$/.test(digits) ? { name: digits.split('').join(' '), phone: digits } : await findPerson(quick.call);
    if (!who) return tell(tNow('I could not find {name} in your contacts. Check the name, or add them to My people.', { name: quick.call }));
    pending = {
      yes: async () => ((await ring(who.phone)) ? undefined : tNow('The phone app is open with the number ready. Press the call button.')),
      no: tNow('Okay, I did not call.'),
    };
    return tell(tNow('Call {name}? Say yes or no.', { name: who.name }));
  }

  if (/^sign in\b|^log ?in\b/i.test(said)) return open('/account/sign-in');
  if (/\b(open|buy|get|add|my) (kin )?credits?\b/i.test(said)) return open('/settings/credits');

  if (place && 'laptop' in place) {
    if (!(await mayI())) return;
    if (!useLaptop.getState().laptops.length) {
      await open('/laptop');
      return speak(tNow("You haven't linked a laptop yet. I opened the laptop page so someone can help you link it."));
    }
    const out = await laptopWish(place.laptop, { confirmed: false });
    const job: Job | undefined = out.ok ? undefined : out.needsYes;
    if (!job) return tell(out.say);
    pending = { yes: async () => (await useLaptop.getState().job({ ...job, confirmed: true } as never)).note ?? 'Done. I told the laptop.', no: 'Okay, I left the laptop alone.' };
    return tell(`${out.say} Are you sure? Hold the button and say yes, or say no.`);
  }
  if (place) return open(place.pathname, place.params);

  // Hearing email and the day's plan needs no credits, so it works without the brain too.
  const canThink = await brainRoute();
  if (!canThink && /\b(e-?mails?|inbox|calendar|my day|meetings?)\b/i.test(said) && !/\b(send|write|reply|email)\s+(to\s+)?(?!is|do|did|have)[a-z]+\s+(that|to|and|saying)\b/i.test(said)) return open('/sight/office', { said });

  // Everything else goes to Kin's brain with its tools (email, messages, calendar, the phone).
  if (canThink) {
    if (useChat.getState().busy) return tell(tNow('I am still working on the last thing you asked. Say stop to cancel it.'));
    const before = useChat.getState().items.length;
    const reply = await useChat.getState().send(said, 'voice');
    if (reply) return show(reply); // already spoken
    const err = useChat.getState().items.slice(before).find((x) => x.kind === 'error');
    if (err && err.kind === 'error') show(explain({ code: err.code }));
    return;
  }
  const { language, userName } = useSettings.getState();
  const free = await freeAnswer(said, { lang: language, userName, t: tNow, locale: formatLocale[language] });
  if (!free.openUrl) return tell(free.text);
  // Opening a web search is no use to someone who can't see it.
  tell(hasSession() ? tNow('I could not find a quick answer to that. With Kin credits I can answer more, and read your email and messages too.') : tNow('I could not find a quick answer to that. Sign in and add Kin credits, and I can do much more. Say "sign in" to start.'));
}

/** Push-to-talk for a screen: hold, speak, let go. */
export function useSightTalk() {
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  const [answer, setAnswer] = useState('');
  const [thinking, setThinking] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  const show = (line: string) => alive.current && setAnswer(line);

  const onSaid = async (said: string) => {
    if (!said.trim()) return;
    setAnswer('');
    setThinking(true);
    try {
      await answerWish(said, pathRef.current, show);
    } catch (e) {
      show(explain(e));
    } finally {
      if (alive.current) setThinking(false);
    }
  };
  const listen = useListen(onSaid);
  return { ...listen, answer, thinking: thinking && !listen.listening, onSaid };
}
