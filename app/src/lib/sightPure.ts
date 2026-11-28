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

const has = (t: string, words: string[]) => words.some((w) => t.includes(w));

/** Picks the screen for what the person said ("read this letter", "how much money is this"). */
export function routeWish(said: string): SightRoute {
  const t = ` ${said.toLowerCase()} `;
  if (has(t, ['sos', 'help me', 'emergency', 'danger', 'i fell', 'call for help', 'egbami', 'taimake', 'nyere m aka'])) return { pathname: '/sight/sos', params: { kind: 'sos' } };
  if (has(t, ['laptop', 'computer', ' pc '])) return { laptop: said };
  if (has(t, ['send money', 'transfer', 'pay ', 'send ₦', 'send n'])) return { pathname: '/sight/money' };
  if (has(t, ['job', 'work for me', 'apply', ' cv ', 'interview', 'employ'])) return { pathname: '/sight/jobs' };
  if (has(t, ['balance', 'my money', 'my account', 'savings', 'save money', 'goal', 'bills', 'my week', 'safety lock', 'spent'])) return { pathname: '/sight/money-care' };
  if (has(t, [' play', 'game', 'echo trail', 'kin asks', 'quiz'])) return { pathname: '/sight/games' };
  if (has(t, ['surprise', 'story', 'riddle', 'proverb', 'good news'])) return { pathname: '/sight/today' };
  if (has(t, ['diary', 'days together', 'what did we do'])) return { pathname: '/sight/diary' };
  if (has(t, ['my voice', 'hey kin', 'learn my voice', 'family voice'])) return { pathname: '/voice/setup' };
  if (has(t, ['note', 'naira', 'money is this', 'how much money', 'count money', 'cash'])) return { pathname: '/sight/look', params: { mode: 'money' } };
  if (has(t, ['medicine', 'drug', 'tablet', 'pill', 'expiry', 'expire'])) return { pathname: '/sight/look', params: { mode: 'medicine' } };
  if (has(t, ['form', 'fill'])) return { pathname: '/sight/look', params: { mode: 'form' } };
  if (has(t, ['colour', 'color', 'match', 'cloth', 'wear'])) return { pathname: '/sight/look', params: { mode: 'color' } };
  if (has(t, ['around', 'in front', 'where am i', 'what is here', 'describe', 'surround'])) return { pathname: '/sight/look', params: { mode: 'around' } };
  if (has(t, ['read', 'letter', 'paper', 'document', 'text', 'sign', 'label'])) return { pathname: '/sight/look', params: { mode: 'read' } };
  if (has(t, ['walk', 'take me', 'direction', 'how do i get', 'go to', 'navigate', 'nearest'])) return { pathname: '/sight/walk', params: { to: said } };
  if (has(t, ['weather', 'rain', 'sun', 'hot', 'flood'])) return { pathname: '/sight/weather' };
  if (has(t, ['scam', 'fake', 'fraud', 'is this real', 'check message', 'check this message'])) return { pathname: '/sight/scam' };
  if (has(t, ['caregiver', 'family', 'my people', 'contacts', 'phone line', 'ussd'])) return { pathname: '/sight/people' };
  if (has(t, ['setting', 'slower', 'faster', 'voice'])) return { pathname: '/sight/settings' };
  return null;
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
