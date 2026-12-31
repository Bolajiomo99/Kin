// Naira notes from the words printed on them, for when there is no internet. Kin only names a
// note when the print agrees with itself; anything unclear is "not sure", never a guess.

export type Naira = 5 | 10 | 20 | 50 | 100 | 200 | 500 | 1000;
export const NOTES: Naira[] = [1000, 500, 200, 100, 50, 20, 10, 5];

/** The value in words, and the person whose name is printed under the portrait. */
const PRINT: Record<Naira, { words: RegExp; person?: RegExp }> = {
  1000: { words: /\bone\s*thousand\b/i, person: /\b(mai[\s-]*bornu|isong)\b/i },
  500: { words: /\bfive\s*hundred\b/i, person: /\b(nnamdi|azikiwe)\b/i },
  200: { words: /\btwo\s*hundred\b/i, person: /\bahmadu\s*bello\b|\bsardauna\b/i },
  100: { words: /\bone\s*hundred\b/i, person: /\b(obafemi|awolowo)\b/i },
  50: { words: /\bfifty\b/i },
  20: { words: /\btwenty\b/i, person: /\b(murtala|muhammed)\b/i },
  10: { words: /\bten\s*naira\b/i, person: /\b(alvan|ikoku)\b/i },
  5: { words: /\bfive\s*naira\b/i, person: /\b(tafawa|balewa)\b/i },
};

export type NoteGuess = { value: Naira; sure: true } | { value: null; sure: false; why: 'no_text' | 'mixed' | 'not_naira' };

export function noteFromPrint(text: string): NoteGuess {
  const t = text.replace(/\s+/g, ' ');
  if (!t.trim()) return { value: null, sure: false, why: 'no_text' };
  const score = new Map<Naira, number>();
  const add = (n: Naira, by: number) => score.set(n, (score.get(n) ?? 0) + by);
  for (const n of NOTES) {
    if (PRINT[n].words.test(t)) add(n, 2);
    if (PRINT[n].person?.test(t)) add(n, 2);
  }
  // Big numbers in the corners. Serial numbers are longer, so only whole matches count.
  for (const m of t.matchAll(/(?<![\d/])(?:₦|N)?\s?(1[,.]?000|500|200|100|50|20|10|5)(?![\d/,.]\d|\d)/g)) add(Number(m[1].replace(/[,.]/g, '')) as Naira, 1);
  const bank = /central\s*bank|nigeria|naira/i.test(t);
  const list = [...score.entries()].sort((a, b) => b[1] - a[1]);
  const [first, second] = list;
  if (!first || (!bank && first[1] < 3)) return { value: null, sure: false, why: 'not_naira' };
  // Two clues for one value, and clearly more than for any other.
  if (first[1] >= 2 && (!second || first[1] - second[1] >= 2)) return { value: first[0], sure: true };
  return { value: null, sure: false, why: 'mixed' };
}

/** A feel for each note, so nobody nearby hears what you hold: long buzzes are hundreds or more, short ones are less. */
const LONG = 420;
const SHORT = 110;
const buzzes = (long: number, short: number) => {
  const out: number[] = [0];
  for (let i = 0; i < long; i++) out.push(LONG, 200);
  for (let i = 0; i < short; i++) out.push(SHORT, 150);
  return out.slice(0, -1);
};
export const NOTE_BUZZ: Record<Naira, number[]> = {
  1000: buzzes(4, 0),
  500: buzzes(3, 0),
  200: buzzes(2, 0),
  100: buzzes(1, 0),
  50: buzzes(0, 4),
  20: buzzes(0, 3),
  10: buzzes(0, 2),
  5: buzzes(0, 1),
};
export const buzzWords = (n: Naira) => {
  const c = NOTE_BUZZ[n].filter((_, i) => i % 2 === 1);
  return `${c.length} ${c[0] === LONG ? 'long' : 'short'} ${c.length === 1 ? 'buzz' : 'buzzes'}`;
};

/** The one note named in Kin's spoken answer, or null when there are several or none. */
export function oneNoteIn(answer: string): Naira | null {
  const t = answer.toLowerCase().replace(/(\d),(\d)/g, '$1$2');
  const found = new Set<Naira>();
  for (const m of t.matchAll(/(?<!\d)(1000|500|200|100|50|20|10|5)(?!\d)(?=\s*-?\s*naira)|₦\s?(1000|500|200|100|50|20|10|5)(?!\d)/g)) found.add(Number(m[1] ?? m[2]) as Naira);
  const words: [RegExp, Naira][] = [[/one thousand[\s-]+naira/, 1000], [/five hundred[\s-]+naira/, 500], [/two hundred[\s-]+naira/, 200], [/one hundred[\s-]+naira/, 100], [/fifty[\s-]+naira/, 50], [/twenty[\s-]+naira/, 20], [/\bten[\s-]+naira/, 10], [/(?<!hundred and )\bfive[\s-]+naira/, 5]];
  for (const [re, n] of words) if (re.test(t)) found.add(n);
  if (found.size !== 1 || /\b(two|three|four|five|six|2|3|4|5|6) (notes|\w+ notes)\b|\bnotes\b/.test(t)) return null;
  return [...found][0];
}

/** Expiry dates printed on medicine: "EXP 03/2027", "Expiry: 12 2026", "EXP. DATE: AUG 2027", "BB 2027-03". */
export function expiryIn(text: string, now = new Date()): { month: number; year: number; expired: boolean; say: string } | null {
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const full = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const at = /\b(?:exp(?:iry|ires|\.)?|use\s*by|best\s*before|bb|e\s*x\s*p)\b[\s.:]*(?:date|dt|on)?[\s.:]*([^\n]{0,24})/gi;
  for (const m of text.matchAll(at)) {
    const s = m[1].toLowerCase();
    let month = 0;
    let year = 0;
    const word = /([a-z]{3})[a-z]*[\s.\-/']*(\d{4}|\d{2})/.exec(s);
    const iso = /(20\d{2})[\s.\-/](\d{1,2})/.exec(s);
    const dmy = /\d{1,2}[\s.\-/](\d{1,2})[\s.\-/](20\d{2}|\d{2})\b/.exec(s);
    const my = /(\d{1,2})[\s.\-/]+(20\d{2}|\d{2})\b/.exec(s);
    if (word && months.includes(word[1])) (month = months.indexOf(word[1]) + 1), (year = Number(word[2]));
    else if (iso) (year = Number(iso[1])), (month = Number(iso[2]));
    else if (dmy) (month = Number(dmy[1])), (year = Number(dmy[2]));
    else if (my) (month = Number(my[1])), (year = Number(my[2]));
    if (year && year < 100) year += 2000;
    if (month < 1 || month > 12 || year < 2015 || year > 2045) continue;
    // Good until the end of the printed month.
    const expired = new Date(year, month, 1).getTime() <= now.getTime();
    return { month, year, expired, say: expired ? `Warning. It expired in ${full[month - 1]} ${year}. Do not take it.` : `It expires in ${full[month - 1]} ${year}.` };
  }
  return null;
}
