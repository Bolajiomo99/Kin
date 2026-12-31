// Office work and product codes in words, with no phone parts so they can be tested anywhere.

/** "Ada Obi <ada@x.com>" → "Ada Obi"; a bare address gives the part before the @. */
export const senderName = (from: string) => {
  const name = from.replace(/<[^>]*>/g, '').replace(/"/g, '').trim();
  return name && !name.includes('@') ? name : (/([^<\s@]+)@/.exec(from)?.[1] ?? 'someone').replace(/[._]+/g, ' ');
};

/** An email made easy to hear: no web addresses, no quoted older mail. */
export function mailToSay(body: string, max = 2500): string {
  const now = body.split(/\n\s*(?:On .{5,120} wrote:|-{2,}\s*Original Message|From: )/)[0];
  const text = now
    .split('\n')
    .filter((l) => !/^\s*>/.test(l))
    .join('\n')
    .replace(/https?:\/\/\S+/g, 'a link')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
  return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}. That is the first part of a long email.` : text;
}

/** A product code (EAN or UPC) whose check digit is right, so a bad scan is never looked up. */
export function isProductCode(code: string): boolean {
  if (!/^(\d{8}|\d{12,13})$/.test(code)) return false;
  const d = [...code].map(Number);
  const check = d.pop()!;
  const sum = d.reverse().reduce((a, n, i) => a + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export const EXAM_HELP = [
  { id: 'time', label: 'Extra time', hear: /\btime\b/i, line: 'extra time to finish each paper' },
  { id: 'reader', label: 'Someone to read the questions', hear: /\bread(er|s|ing)?\b/i, line: 'a reader to read the questions to me' },
  { id: 'writer', label: 'Someone to write my answers', hear: /\bwrit(e|er|es|ing)\b|\bscribe\b/i, line: 'a scribe to write down my answers' },
  { id: 'braille', label: 'Papers in braille', hear: /\bbraille\b/i, line: 'question papers in braille' },
  { id: 'large', label: 'Papers in large print', hear: /\blarge|\bbig\b/i, line: 'question papers in large print' },
  { id: 'computer', label: 'A computer that talks', hear: /\bcomputer|\blaptop|\btalks?\b/i, line: 'a computer with a screen reader' },
] as const;
export type ExamNeed = (typeof EXAM_HELP)[number]['id'];

export const examNeeds = (said: string): ExamNeed[] => EXAM_HELP.filter((x) => x.hear.test(said)).map((x) => x.id);

/** The letter to a school or exam body. It only says what the person chose. */
export function examLetter(needs: ExamNeed[], exam: string, name: string, day: string): string {
  const lines = EXAM_HELP.filter((x) => needs.includes(x.id)).map((x) => x.line);
  const list = lines.length > 1 ? `${lines.slice(0, -1).join(', ')} and ${lines[lines.length - 1]}` : lines[0];
  return `${day}\n\nDear Exams Officer,\n\nMy name is ${name || '(your name)'}. I am blind or have low vision, and I am taking ${exam || 'the coming exam'}.\n\nSo that I can take it fairly, please may I have ${list}.\n\nPlease tell me which form or medical paper you need from me, and by what date. I would be glad to come in and talk about it.\n\nThank you.\n\nYours faithfully,\n${name || '(your name)'}`;
}
