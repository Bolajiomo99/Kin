// Kin Sight helpers with no phone parts, so they can be tested anywhere.

/** Taps measured as gaps in milliseconds. Two rhythms match if every gap is within 35% (or 180 ms). */
export function rhythmMatches(want: number[], got: number[]) {
  if (want.length < 2 || want.length !== got.length) return false;
  return want.every((w, i) => Math.abs(w - got[i]) <= Math.max(180, w * 0.35));
}

// ---- Motion: a fall, or a hard shake for SOS (values in g)

/** Free fall (almost no weight) then a hard hit within a second = a likely fall. */
export function fallDetector() {
  let lowAt = 0;
  return (gForce: number, now: number) => {
    if (gForce < 0.35) lowAt = now;
    if (gForce > 2.6 && lowAt && now - lowAt < 1000) {
      lowAt = 0;
      return true;
    }
    return false;
  };
}

/** Three hard shakes within two seconds = SOS. */
export function shakeDetector() {
  const hits: number[] = [];
  return (gForce: number, now: number) => {
    if (gForce < 2.7) return false;
    if (hits.length && now - hits[hits.length - 1] < 250) return false;
    hits.push(now);
    while (hits.length && now - hits[0] > 2000) hits.shift();
    if (hits.length >= 3) {
      hits.length = 0;
      return true;
    }
    return false;
  };
}

// ---- Spoken wishes on the Kin Sight home

export type SightRoute = { pathname: string; params?: Record<string, string> } | { laptop: string } | null;

/** Whole words only ("read" must not match "bread"); a trailing * matches the start of a word. */
const has = (t: string, words: string[]) =>
  words.some((w) => {
    const open = w.endsWith('*');
    const body = (open ? w.slice(0, -1) : w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
    return new RegExp(`(^|[^\\p{L}\\p{N}])${body}${open ? '' : '(?![\\p{L}\\p{N}])'}`, 'iu').test(t);
  });

/** Someone in trouble. "Help me read this" is not an emergency; "help me" on its own is. */
export function isSos(said: string) {
  const t = said.toLowerCase().trim();
  if (has(t, ['sos', 's o s', 's.o.s', 'emergency', 'i am in danger', "i'm in danger", 'i fell', 'i have fallen', 'call for help', 'send help', 'get help', 'egbami', 'gba mi', 'taimake ni', 'nyere m aka', 'nyere m', 'epp me o'])) return true;
  return /^(please |abeg |kin |hey kin |somebody |someone )*(help( me)?)( (please|now|abeg|oh?|kin|quick(ly)?))*[.!]*$/.test(t.replace(/,/g, ''));
}

/** The place in "take me to the nearest pharmacy" or "how do I get to Balogun market please". */
export function placeIn(said: string) {
  const m = /\b(?:take me|walk(?: me)?|directions?|guide me|navigate|lead me|bring me|ride|i want to go|get|go)\s+(?:to|home)\b\s*(.*)$/i.exec(said.trim());
  if (m) return (m[1] || (/\bhome\b/i.test(m[0]) ? 'home' : '')).replace(/[?.!]+$/, '').replace(/\s+(please|abeg|now|on foot)$/i, '').trim();
  const near = /\b(?:where(?:'s| is)|find)\s+(?:the\s+|a\s+)?(nearest .+)$/i.exec(said.trim());
  return (near?.[1] ?? '').replace(/[?.!]+$/, '').trim();
}

/** Picks the screen for what the person said ("read this letter", "how much money is this"). */
export function routeWish(said: string): SightRoute {
  const t = said.toLowerCase();
  if (isSos(said)) return { pathname: '/sight/sos', params: { kind: 'sos' } };
  if (/\b(reader|scribe|extra time|braille|help|letter)\b.*\bexams?\b|\bexams?\b.*\b(reader|scribe|extra time|braille|help|letter)\b/.test(t)) return { pathname: '/sight/learn', params: { said } };
  if (/\bwrite\b.*\bletter\b/.test(t) || has(t, ['office work', 'my office'])) return { pathname: '/sight/office', params: { said } };
  if (has(t, ['laptop', 'computer', 'pc'])) return { laptop: said };
  if (has(t, ['email*', 'inbox', 'whatsapp', 'calendar', 'reply to', 'text message to'])) return null;
  if (has(t, ['scam*', 'fraud*', 'is this real', 'is it real', 'check message', 'check this message', 'check a message'])) return { pathname: '/sight/scam' };
  if (has(t, ['is everything working', 'what is working', 'what is not working', "what's not working", 'check kin', 'check yourself', 'why is it not working'])) return { pathname: '/sight/check' };
  if (has(t, ['delete everything', 'erase everything', 'delete my data'])) return { pathname: '/settings/privacy' };
  if (has(t, ['my things', 'barcode', 'scan', 'scan this', 'sticker*', 'name this', 'what product', 'which product'])) return { pathname: '/sight/things' };
  if (has(t, ['did i take', 'i took my', 'i have taken my', "i've taken my", 'medicine reminder*', 'medicine time', 'my medicine*', 'my drugs', 'my tablets', 'my pills', 'remind me to take my'])) return { pathname: '/sight/pills', params: { said } };
  if (/\b(i|we) (just )?sold\b|\brecord (a )?sale\b/.test(t) || has(t, ['my business', 'my shop', 'my sales', 'sales today', 'how much did i sell', 'my stock', 'what did i sell'])) return { pathname: '/sight/business', params: { said } };
  if (has(t, ['send money', 'transfer', 'pay', 'send naira']) || /\bsend\s+(₦|n)?\d/.test(t)) return { pathname: '/sight/money' };
  if (/\bjob replies\b|\brepl(y|ies)\b.*\bjobs?\b/.test(t)) return { pathname: '/sight/jobs/tracker', params: { said } };
  if (has(t, ['job*', 'find work', 'find me work', 'work for me', 'apply', 'cv', 'interview', 'employ*'])) return { pathname: '/sight/jobs' };
  if (has(t, ['balance', 'my money', 'my account', 'savings', 'save money', 'goal*', 'bills', 'my week', 'safety lock', 'i spent', 'did i spend'])) return { pathname: '/sight/money-care' };
  if (has(t, ['quiz me', 'teach me', 'learn', 'study', 'exam*', 'my lesson*', 'read my book', 'lecture'])) return { pathname: '/sight/learn', params: { said } };
  if (has(t, ['play', 'game*', 'echo trail', 'kin asks', 'quiz'])) return { pathname: '/sight/games' };
  if (has(t, ['surprise', 'story', 'riddle', 'proverb', 'good news', 'joke'])) return { pathname: '/sight/today' };
  if (has(t, ['diary', 'days together', 'what did we do'])) return { pathname: '/sight/diary' };
  if (has(t, ['my voice', 'learn my voice', 'family voice'])) return { pathname: '/voice/setup' };
  if (has(t, ['hey kin'])) return { pathname: '/voice/wake', params: { said } };
  if (has(t, ['volunteer', 'someone who can see', 'sighted person', 'be my eyes'])) return { pathname: '/sight/volunteer' };
  if (has(t, ['naira', 'money is this', 'how much money', 'count money', 'count my money', 'cash', 'this note', 'these notes', 'money note*', 'which note', 'what note'])) return { pathname: '/sight/look', params: { mode: 'money' } };
  if (has(t, ['medicine*', 'drug*', 'tablet*', 'pill*', 'expiry', 'expire*'])) return { pathname: '/sight/look', params: { mode: 'medicine' } };
  if (has(t, ['form', 'forms', 'fill'])) return { pathname: '/sight/form' };
  if (has(t, ['light on', 'lights on', 'light off', 'is it dark', 'find the light', 'find light', 'window'])) return { pathname: '/sight/light' };
  if (has(t, ['colour*', 'color*', 'match', 'cloth*', 'wear'])) return { pathname: '/sight/look', params: { mode: 'color' } };
  if (has(t, ['save this place', 'my places', 'remember this place', 'saved places'])) return { pathname: '/sight/places', params: { said } };
  if (has(t, ['where am i', 'which way', 'compass', 'what street'])) return { pathname: '/sight/places', params: { said: 'where am i' } };
  if (has(t, ['around', 'in front', 'what is here', "what's here", 'describe', 'surround*', 'what do you see', 'what can you see'])) return { pathname: '/sight/look', params: { mode: 'around' } };
  if (has(t, ['walk', 'take me', 'direction*', 'how do i get', 'go to', 'navigate', 'nearest', 'guide me', 'book a ride', 'uber', 'ride to'])) {
    const to = placeIn(said);
    return { pathname: '/sight/walk', params: to ? { to } : undefined };
  }
  if (has(t, ['read', 'letter', 'paper', 'document', 'sign', 'label'])) return { pathname: '/sight/look', params: { mode: 'read' } };
  if (has(t, ['weather', 'rain', 'raining', 'sunny', 'flood*', 'umbrella', 'how hot', 'harmattan'])) return { pathname: '/sight/weather' };
  if (has(t, ['caregiver*', 'my family', 'my people', 'phone line', 'ussd'])) return { pathname: '/sight/people' };
  if (has(t, ['setting*', 'speak slower', 'speak faster', 'slower', 'faster', 'change voice'])) return { pathname: '/sight/settings' };
  if (has(t, ['more things', 'show more', 'open more'])) return { pathname: '/sight/more' };
  return null;
}

/** Small things Kin does on the spot, from any screen, with no internet. */
export type QuickWish = 'back' | 'home' | 'again' | 'stop' | 'help' | 'time' | 'date' | { call: string } | { remind: string } | null;

export function quickWish(said: string): QuickWish {
  const t = said.toLowerCase().trim().replace(/^(please|kin|hey kin|abeg)[, ]+/, '').replace(/[?.!]+$/, '').trim();
  if (/^(go )?back$|^close( this)?$/.test(t)) return 'back';
  if (/^(go )?(to )?(kin sight )?home( screen| page)?$|^main (screen|menu)$/.test(t)) return 'home';
  if (/^(say (it|that) again|repeat( (it|that))?|again|come again|pardon|what did you say)$/.test(t)) return 'again';
  if (/^(stop|stop talking|be quiet|quiet|shut up|enough|okay stop)$/.test(t)) return 'stop';
  if (/^(help|what can (you|i) (do|say)|what can you do for me|options|menu)$/.test(t) && t !== 'help') return 'help';
  if (/^(what('s| is) the time|what time is it|time|tell me the time)( now)?$/.test(t)) return 'time';
  if (/^(what('s| is) (the date|today('s date)?)|what day is (it|today)|date|what day is it today)$/.test(t)) return 'date';
  const call = /^(?:call|ring|phone|dial)\s+(?:my\s+)?(.{2,40})$/.exec(t);
  if (call && !/^(for help|a volunteer|volunteer)$/.test(call[1])) return { call: call[1] };
  const remind = /^(?:remind me|set a reminder|set reminder)\s+(?:to |about |for )?(.+)$/i.exec(said.trim().replace(/^(please|kin|hey kin|abeg)[, ]+/i, ''));
  if (remind) return { remind: remind[1].replace(/[.!]+$/, '') };
  return null;
}

export const saysYes = (s: string) => /\b(yes|yeah|yep|yup|ok|okay|sure|do it|correct|right|go ahead|send it|oui|ja|sí|si|bẹẹni|beeni|ehn|ee)\b/i.test(s) && !saysNo(s);
export const saysNo = (s: string) => /\b(no|nope|don't|do not|dont|stop|cancel|wrong|never mind|rara|mba|a'a)\b/i.test(s);

/** What Kin says when listening didn't work. */
export function heardProblem(code: string): string {
  switch (code) {
    case 'not-allowed':
      return 'I cannot hear you because the microphone is not allowed. Open your phone settings, then Apps, then Kin, then Permissions, and allow the microphone.';
    case 'service-not-allowed':
      return 'This phone has no speech service I can use. Ask someone to install or switch on Speech Services by Google.';
    case 'network':
      return 'I need the internet to understand speech on this phone. You can still touch the buttons.';
    case 'no-speech':
    case 'speech-timeout':
      return 'I did not hear anything. Hold the button and speak after the buzz.';
    case 'busy':
    case 'too-many-requests':
      return 'The microphone is busy. Wait a moment and try again.';
    default:
      return 'I could not hear you that time. Please try again.';
  }
}

// ---- Why something didn't work, in words

export type Why = { status?: number; message?: string; code?: string };

const NOT_ON: Record<string, string> = {
  maps_not_ready: 'Map directions are not switched on yet.',
  sms_not_ready: 'Text messages from Kin are not switched on yet.',
  face_not_ready: 'The face check is not switched on yet.',
  voiceprint_not_ready: 'The voice check for money is not switched on yet.',
  money_not_ready: 'Sending money is not switched on yet. Nothing was sent.',
  jobs_not_ready: 'Job search is not switched on yet.',
  bank_not_ready: 'Bank linking is not switched on yet.',
  naija_voice_not_ready: 'Nigerian language voices are not switched on yet, so I will use English.',
};

/** One plain sentence for any failure: never "try again" when trying again can't help. */
export function whyNot(e: unknown): string {
  const w = (e ?? {}) as Why;
  const c = w.code ?? w.message ?? '';
  if (c === 'no_key' || c === 'no_credits') return 'I need Kin credits for that. If you have not signed in, say "sign in". Then say "open credits", or ask someone you trust to add some.';
  if (c === 'bad_key') return 'The key in Settings was refused. Ask someone you trust to check it.';
  if (c === 'budget') return 'You have reached the spending limit you set for this month. You can raise it in Settings.';
  if (c === 'refused') return 'I am not able to help with that one.';
  if (NOT_ON[c]) return NOT_ON[c];
  if (c.endsWith('_not_ready')) return 'That is not switched on yet.';
  if (w.status === 401) return 'You need to sign in to Kin for that. Say "sign in" and I will open it.';
  if (c === 'slow') return 'The internet is very slow just now. Try again in a moment.';
  if (w.status === 0 || c === 'offline' || /network request failed/i.test(c)) return 'I cannot reach the internet. Check your data or Wi-Fi, then try again.';
  if (w.status === 429 || c === 'busy') return 'I am a little busy. Wait a minute and try again.';
  if ((w.status ?? 0) >= 500) return 'Kin’s server had a problem. It is not your fault. Try again soon.';
  return 'That did not work. Please try again.';
}

// ---- Hearing numbers

const words: Record<string, number> = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
/** "zero eight one two…" or "0812…" → digits. */
export const spokenDigits = (s: string) =>
  s
    .toLowerCase()
    .split(/[\s,.-]+/)
    .map((w) => (w in words ? String(words[w]) : w.replace(/\D/g, '')))
    .join('');

/** "five thousand", "5k", "₦2,500" → naira. */
export function spokenAmount(s: string): number {
  const t = s.toLowerCase().replace(/[₦,]/g, '').replace(/naira/g, '');
  const m = /(\d+(?:\.\d+)?)\s*(k|thousand|million|m)?/.exec(t);
  if (m) return Math.round(Number(m[1]) * (m[2]?.startsWith('k') || m[2] === 'thousand' ? 1000 : m[2]?.startsWith('m') ? 1_000_000 : 1));
  const n: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, fifty: 50, hundred: 100 };
  let total = 0;
  let cur = 0;
  for (const w of t.split(/\s+/)) {
    if (w in n && w !== 'hundred') cur += n[w];
    else if (w === 'hundred') cur = (cur || 1) * 100;
    else if (w === 'thousand') (total += (cur || 1) * 1000), (cur = 0);
    else if (w === 'million') (total += (cur || 1) * 1_000_000), (cur = 0);
  }
  return total + cur;
}

/** Metres between two points (good enough for walking). */
export function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6_371_000;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat);
  const dLon = toR(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Compass direction from a to b, in degrees (0 = north, 90 = east). */
export function bearing(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

/** Where something is from the way you face: straight ahead, to your left, behind you… */
export function turnWords(heading: number, to: number): { words: string; side: 'ahead' | 'left' | 'right' | 'behind' } {
  const d = ((to - heading + 540) % 360) - 180;
  const n = Math.abs(d);
  if (n <= 22) return { words: 'straight ahead', side: 'ahead' };
  if (n >= 158) return { words: 'behind you', side: 'behind' };
  const s = d < 0 ? 'left' : 'right';
  return { words: n < 68 ? `a little to your ${s}` : n < 113 ? `on your ${s}` : `behind you, to your ${s}`, side: s };
}

/** Vibrations you can feel: two short taps for left, one long for right, one short for ahead, three for behind. */
export const TURN_BUZZ = { left: [0, 90, 110, 90], right: [0, 500], ahead: [0, 90], behind: [0, 90, 90, 90, 90, 90] } as const;

export const compassWords = (h: number) => ['north', 'north east', 'east', 'south east', 'south', 'south west', 'west', 'north west'][Math.round((((h % 360) + 360) % 360) / 45) % 8];

export const spokenDistance = (m: number) => (m < 1000 ? `${Math.max(5, Math.round(m / 5) * 5)} metres` : `${(m / 1000).toFixed(1).replace(/\.0$/, '')} kilometres`);

// ---- SOS words

/** How an SOS went out. "draft" means the messages app is open and someone still has to press send. */
export type SosResult = { how: 'server' | 'phone' | 'draft' | 'none'; count: number };

export const mapLink = (p: { lat: number; lon: number }) => `https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;

export const sosText = (kind: 'sos' | 'fall', name: string, pt: { lat: number; lon: number } | null) =>
  `${kind === 'fall' ? 'FALL' : 'SOS'} from ${name || 'your Kin Sight friend'}: ${kind === 'fall' ? 'it looks like I fell and did not answer' : 'I need help now'}.${pt ? ` I'm here: ${mapLink(pt)}` : ' I could not get my location.'} Please call me.`;

/** Only claims what really happened. */
export function sosLine(r: SosResult) {
  const who = `${r.count} of your people`;
  if (r.how === 'server' || r.how === 'phone') return `Done. I sent a text to ${who}. Stay where you are if you can.`;
  if (r.how === 'draft') return 'The message is ready but not sent yet. Press send, near the bottom right of the screen, or ask someone near you to press it.';
  return "I couldn't send a message to anyone. Please call 112 now. The button is on this screen.";
}

// ---- Light

/** How bright it is, from the phone's light sensor (in lux). */
export const lightWords = (lux: number) => (lux < 5 ? 'It is dark. No light is on.' : lux < 50 ? 'There is a little light.' : lux < 500 ? 'A light is on, or it is day.' : lux < 5000 ? 'It is bright here, like near a window.' : 'Very bright, like sunshine.');
/** Milliseconds between buzzes: slow in the dark, quick in bright light. */
export const lightGap = (lux: number) => Math.round(Math.max(120, 1600 - 370 * Math.log10(1 + Math.max(0, lux))));

/** Which side a map step turns to ("turn-slight-left", "uturn-right", "roundabout"…). */
export const turnSide = (maneuver: string | null): 'left' | 'right' | 'ahead' => (/left/.test(maneuver ?? '') ? 'left' : /right/.test(maneuver ?? '') ? 'right' : 'ahead');
