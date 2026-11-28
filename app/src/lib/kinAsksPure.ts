// Kin Asks: riddles, a Nigeria quiz and proverbs, played by voice. Kin asks, you answer out loud,
// and Kin is kind about spelling and accents (it matches answers loosely).

export type AskKind = 'riddle' | 'quiz' | 'proverb';
export type Ask = { id: string; kind: AskKind; q: string; a: string[]; hint: string; tell?: string; lang?: 'en' | 'yo'; pack?: string };

export const ASKS: Ask[] = [
  // Riddles
  { id: 'r1', kind: 'riddle', q: 'What has keys but cannot open a single door?', a: ['piano', 'keyboard'], hint: 'You play it.' },
  { id: 'r2', kind: 'riddle', q: 'The more you take, the more you leave behind. What are they?', a: ['footsteps', 'steps', 'footprints'], hint: 'You make them when you walk.' },
  { id: 'r3', kind: 'riddle', q: 'What has to be broken before you can use it?', a: ['egg', 'an egg'], hint: 'Breakfast.' },
  { id: 'r4', kind: 'riddle', q: 'I speak without a mouth and hear without ears. What am I?', a: ['echo', 'an echo'], hint: 'Shout in a big empty room.' },
  { id: 'r5', kind: 'riddle', q: 'What gets wetter the more it dries?', a: ['towel', 'a towel'], hint: 'After your bath.' },
  { id: 'r6', kind: 'riddle', q: 'What has a neck but no head?', a: ['bottle', 'a bottle'], hint: 'You drink from it.' },
  { id: 'r7', kind: 'riddle', q: 'What goes up but never comes down?', a: ['age', 'your age'], hint: 'Every birthday.' },
  { id: 'r8', kind: 'riddle', q: 'What is full of holes but still holds water?', a: ['sponge', 'a sponge'], hint: 'You wash plates with it.' },
  { id: 'r9', kind: 'riddle', q: 'What can you catch but not throw?', a: ['cold', 'a cold'], hint: 'Achoo!' },
  { id: 'r10', kind: 'riddle', q: 'What has hands but cannot clap?', a: ['clock', 'a clock', 'watch'], hint: 'Tick tock.' },
  { id: 'r11', kind: 'riddle', q: 'What belongs to you, but other people use it more than you?', a: ['name', 'your name', 'my name'], hint: 'People call you by it.' },
  { id: 'r12', kind: 'riddle', q: 'What runs but never walks, and has a bed but never sleeps?', a: ['river', 'a river'], hint: 'The Niger is one.' },
  // Riddle pack two (a star shop treat): harder ones.
  { id: 'r21', kind: 'riddle', pack: 'riddles-2', q: 'What can fill a room but takes up no space?', a: ['light', 'sound', 'air'], hint: 'Switch it on.' },
  { id: 'r22', kind: 'riddle', pack: 'riddles-2', q: 'What has many teeth but cannot bite?', a: ['comb', 'a comb', 'zip', 'zipper', 'saw'], hint: 'For your hair.' },
  { id: 'r23', kind: 'riddle', pack: 'riddles-2', q: 'If you have me, you want to share me. If you share me, you no longer have me. What am I?', a: ['secret', 'a secret'], hint: 'Shh!' },
  { id: 'r24', kind: 'riddle', pack: 'riddles-2', q: 'What comes once in a minute, twice in a moment, but never in a thousand years?', a: ['m', 'letter m', 'the letter m'], hint: 'Spell the words.' },
  { id: 'r25', kind: 'riddle', pack: 'riddles-2', q: 'I have cities but no houses, rivers but no water, roads but no cars. What am I?', a: ['map', 'a map'], hint: 'Kin uses one when you walk.' },
  { id: 'r26', kind: 'riddle', pack: 'riddles-2', q: 'What is so fragile that saying its name breaks it?', a: ['silence'], hint: 'Very quiet.' },
  // Nigeria quiz
  { id: 'q1', kind: 'quiz', q: 'What is the capital of Nigeria?', a: ['abuja'], hint: 'It took over from Lagos in 1991.' },
  { id: 'q2', kind: 'quiz', q: 'In what year did Nigeria become independent?', a: ['1960', 'nineteen sixty'], hint: 'October the first, nineteen…' },
  { id: 'q3', kind: 'quiz', q: 'Which river gives Nigeria its name?', a: ['niger', 'river niger', 'the niger'], hint: 'It meets the Benue at Lokoja.' },
  { id: 'q4', kind: 'quiz', q: 'How many states does Nigeria have?', a: ['36', 'thirty six', 'thirty-six'], hint: 'Plus the FCT.' },
  { id: 'q5', kind: 'quiz', q: 'What colours are on the Nigerian flag?', a: ['green and white', 'green white', 'green white green', 'white and green'], hint: 'Two colours.' },
  { id: 'q6', kind: 'quiz', q: 'What is the name of Nigeria’s money?', a: ['naira', 'the naira'], hint: 'One hundred kobo make one.' },
  { id: 'q7', kind: 'quiz', q: 'Which Nigerian wrote Things Fall Apart?', a: ['chinua achebe', 'achebe'], hint: 'His first name is Chinua.' },
  { id: 'q8', kind: 'quiz', q: 'What is the largest city in Nigeria?', a: ['lagos'], hint: 'Eko.' },
  { id: 'q9', kind: 'quiz', q: 'What do we call the national football team of Nigeria?', a: ['super eagles', 'the super eagles', 'eagles'], hint: 'A big bird.' },
  { id: 'q10', kind: 'quiz', q: 'Which Nigerian won the Nobel Prize for Literature in 1986?', a: ['wole soyinka', 'soyinka'], hint: 'Kongi.' },
  // Proverbs: Kin starts, you finish.
  { id: 'p1', kind: 'proverb', q: 'Finish the proverb: When the music changes…', a: ['so does the dance', 'the dance changes', 'dance changes', 'change your dance'], hint: 'What do your feet do?', tell: 'When the music changes, so does the dance. Be ready to adapt.' },
  { id: 'p2', kind: 'proverb', q: 'Finish the proverb: The child who is not embraced by the village…', a: ['will burn it down to feel its warmth', 'burn it down', 'burn the village', 'burns it down'], hint: 'Fire.', tell: 'The child not embraced by the village will burn it down to feel its warmth.' },
  { id: 'p3', kind: 'proverb', q: 'Finish the proverb: If you want to go fast, go alone. If you want to go far…', a: ['go together', 'together'], hint: 'With others.', tell: 'If you want to go far, go together.' },
  { id: 'p4', kind: 'proverb', q: 'Finish the proverb: However long the night…', a: ['the dawn will break', 'dawn will come', 'morning will come', 'the day will break', 'dawn'], hint: 'The sun comes back.', tell: 'However long the night, the dawn will break.' },
  { id: 'p5', kind: 'proverb', lang: 'yo', q: 'Parí òwe yìí: Àgbà kì í wà lọ́jà…', a: ['kori omo tuntun wo', 'ki ori omo tuntun wo', 'ori omo tuntun wo', 'omo tuntun'], hint: 'Orí ọmọ tuntun…', tell: 'Àgbà kì í wà lọ́jà kí orí ọmọ tuntun wọ́. An elder in the market will not let a baby’s head hang crooked: elders put things right.' },
  { id: 'p6', kind: 'proverb', lang: 'yo', q: 'Parí òwe yìí: Ilé ọba tó jó…', a: ['ewa lo bu si', 'ewa lo busi', 'ewa'], hint: 'Ẹwà…', tell: 'Ilé ọba tó jó, ẹwà ló bù sí. When the king’s palace burns, it is rebuilt more beautiful.' },
];

/** Lower case, no accents or punctuation, no leading "a/an/the". */
export function norm(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(a|an|the|is|it|its|it's)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function editDistance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Right if any accepted answer is said, is inside what was said, or is one or two letters off. */
export function isRight(said: string, ask: Ask): boolean {
  const s = norm(said);
  if (!s) return false;
  return ask.a.some((raw) => {
    const a = norm(raw);
    if (!a) return false;
    if (s === a || ` ${s} `.includes(` ${a} `)) return true;
    const slack = a.length <= 4 ? 0 : a.length <= 8 ? 1 : 2;
    return editDistance(s, a) <= slack || s.split(' ').some((w) => w.length > 4 && editDistance(w, a) <= slack);
  });
}

export const wantsHint = (said: string) => /\b(hint|help|clue|i don'?t know|no idea)\b/i.test(said);
export const givesUp = (said: string) => /\b(give up|tell me|skip|pass|next)\b/i.test(said);

/** A round of questions of one kind (or all), not repeating what was played recently. */
export function pickRound(kind: AskKind | 'all', recent: string[], n = 5, rnd: () => number = Math.random, owned: string[] = []): Ask[] {
  const pool = ASKS.filter((x) => (kind === 'all' || x.kind === kind) && (!x.pack || owned.includes(x.pack)));
  const fresh = pool.filter((x) => !recent.includes(x.id));
  const from = fresh.length >= n ? fresh : pool;
  const copy = [...from];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

/** 2 points without a hint, 1 with one. */
export const pointsFor = (right: boolean, hinted: boolean) => (right ? (hinted ? 1 : 2) : 0);
