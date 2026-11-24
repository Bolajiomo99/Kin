// Kin Sight for any phone: the USSD menu and the voice line, both through Africa's Talking.
// A button phone with no data still gets SOS, weather and safety, a volunteer and a call back.
// The caller is known by their number, which they link in the app with a PIN.
import type { SightProfile } from '../store.ts';
import { xml } from './at.ts';

export type LineDeps = {
  /** The linked profile for a phone number, or null. */
  who(phone: string): Promise<{ userId: string; profile: SightProfile; name: string } | null>;
  checkPin(profile: SightProfile, pin: string): Promise<boolean>;
  sos(userId: string, profile: SightProfile, via: 'ussd' | 'call'): Promise<number>; // how many people were told
  weather(profile: SightProfile): Promise<string | null>;
  callBack(phone: string): Promise<boolean>;
  volunteerPhone: string | null;
};

const MENU = 'CON Kin Sight\n1 SOS: alert my people\n2 Weather and safety\n3 Kin, call me\n4 Talk to a volunteer';
const NOT_LINKED = 'END This number is not linked to Kin Sight yet. In the app, open Settings, then Phone line, to link it.';

/**
 * One USSD step. `text` is everything typed so far, joined with "*" (Africa's Talking's format).
 * Answers start with CON (more to come) or END (the session closes).
 */
export async function ussd(phone: string, text: string, d: LineDeps): Promise<string> {
  const me = await d.who(phone);
  if (!me) return NOT_LINKED;
  const parts = text ? text.split('*') : [];
  if (!parts.length) return MENU;
  switch (parts[0]) {
    case '1': {
      // SOS is fast on purpose: one more key to confirm, no PIN.
      if (parts.length === 1) return 'CON Send SOS to your people now?\n1 Yes, send\n2 No';
      if (parts[1] !== '1') return 'END Okay, nothing was sent.';
      const n = await d.sos(me.userId, me.profile, 'ussd');
      return n ? `END SOS sent to ${n} ${n === 1 ? 'person' : 'people'}. Stay where you are if you can.` : 'END I could not reach anyone. Please call 112.';
    }
    case '2': {
      const w = await d.weather(me.profile);
      return `END ${w ?? "I can't get the weather right now. Please try again soon."}`.slice(0, 182);
    }
    case '3': {
      const ok = await d.callBack(phone);
      return ok ? 'END Kin will call you in a moment.' : 'END Kin cannot call right now. Please try again later.';
    }
    case '4':
      if (!d.volunteerPhone) return 'END Volunteers are not on the phone line yet. Kin will tell you when they are.';
      return `END Call our volunteers on ${d.volunteerPhone}. Kin will text you the number too.`;
    default:
      return MENU;
  }
}

type Say = { text: string };
const say = ({ text }: Say) => `<Say voice="woman" playBeep="false">${xml(text)}</Say>`;
const ask = (text: string, callback: string, digits = 1) =>
  `<GetDigits timeout="12" finishOnKey="#" numDigits="${digits}" callbackUrl="${xml(callback)}">${say({ text })}</GetDigits>${say({ text: "I didn't hear anything. Goodbye for now." })}`;
const wrap = (inner: string) => `<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`;

/** Who is in which step of a call. Calls are short, so memory is enough; a restart just starts the call menu again. */
export type CallState = Map<string, { stage: 'pin' | 'menu'; tries: number; at: number }>;

/**
 * One turn of the voice line. Africa's Talking calls this when the call starts and again
 * with the keys pressed (dtmfDigits).
 */
export async function voice(
  call: { sessionId: string; phone: string; digits: string | null; active: boolean },
  d: LineDeps,
  state: CallState,
  callback: string,
): Promise<string> {
  for (const [k, v] of state) if (Date.now() - v.at > 30 * 60_000) state.delete(k);
  if (!call.active) {
    state.delete(call.sessionId);
    return wrap('');
  }
  const me = await d.who(call.phone);
  if (!me) return wrap(say({ text: 'Hello, this is Kin. This number is not linked to Kin Sight yet. Open the app, go to Settings, then Phone line. Goodbye.' }));
  const s = state.get(call.sessionId) ?? { stage: 'pin' as const, tries: 0, at: Date.now() };
  state.set(call.sessionId, s);
  const menu = 'Press 1 for SOS. Press 2 for the weather and safety. Press 3 to talk to a volunteer. Press 9 to hear this again.';

  if (s.stage === 'pin') {
    if (!call.digits) return wrap(ask(`Hello ${me.name || 'friend'}, it's Kin. Please type your Kin PIN, then the hash key.`, callback, 6));
    if (!(await d.checkPin(me.profile, call.digits.replace(/#$/, '')))) {
      s.tries += 1;
      if (s.tries >= 3) {
        state.delete(call.sessionId);
        return wrap(say({ text: "That PIN didn't match three times, so I'll end the call to keep you safe. Goodbye." }));
      }
      return wrap(ask("That PIN didn't match. Please try again, then press hash.", callback, 6));
    }
    s.stage = 'menu';
    return wrap(ask(`Thank you. ${menu}`, callback));
  }

  switch (call.digits?.replace(/#$/, '')) {
    case '1': {
      const n = await d.sos(me.userId, me.profile, 'call');
      return wrap(ask(n ? `I sent your SOS to ${n} ${n === 1 ? 'person' : 'people'}. Stay where you are if you can. ${menu}` : `I couldn't reach anyone. Please hang up and call 1 1 2. ${menu}`, callback));
    }
    case '2': {
      const w = await d.weather(me.profile);
      return wrap(ask(`${w ?? "I can't get the weather right now."} ${menu}`, callback));
    }
    case '3':
      if (!d.volunteerPhone) return wrap(ask(`Volunteers are not on the phone line yet. ${menu}`, callback));
      return wrap(`${say({ text: 'Connecting you to a volunteer now.' })}<Dial phoneNumbers="${xml(d.volunteerPhone)}" record="false"/>`);
    default:
      return wrap(ask(menu, callback));
  }
}
