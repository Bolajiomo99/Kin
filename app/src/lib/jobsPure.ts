// The job helper's phone-side rules with no phone parts (shared shape with the server's rules).

export type ReplyKind = 'interview' | 'offer' | 'rejected' | 'more_info' | 'other';

/** What an employer's email says, roughly. */
export function classifyReply(text: string): ReplyKind {
  const t = text.toLowerCase();
  if (/\b(unfortunately|regret to inform|not (?:been )?successful|will not be (?:moving|proceeding)|other candidates|not shortlisted|position has been filled)\b/.test(t)) return 'rejected';
  if (/\b(offer letter|pleased to offer|job offer|we would like to offer|employment offer)\b/.test(t)) return 'offer';
  if (/\b(interview|shortlisted|invite you|assessment|screening call|meet with)\b/.test(t)) return 'interview';
  if (/\b(please (?:send|provide|submit)|could you (?:send|share)|additional (?:information|documents)|we need)\b/.test(t)) return 'more_info';
  return 'other';
}

/** The questions Kin asks to get to know a job seeker, in order. Each fills one part of the profile. */
export const INTERVIEW = [
  { key: 'name', q: 'First, what is your full name?' },
  { key: 'roles', q: 'What kind of work do you want? You can say more than one, like customer care or teaching.' },
  { key: 'skills', q: 'What are you good at? Tell me your skills, like typing, speaking Yoruba, or using a computer with a screen reader.' },
  { key: 'experienceYears', q: 'How many years have you worked, in total? Say zero if this is your first job.' },
  { key: 'education', q: 'What is the highest school you finished, and what did you study?' },
  { key: 'location', q: 'Which city do you want to work in? Say "anywhere" if you can work from home.' },
  { key: 'minPay', q: 'What is the lowest monthly pay you would take? You can say skip.' },
  { key: 'about', q: 'Last one. Tell me a little about yourself, as you would to an employer.' },
] as const;

export type InterviewKey = (typeof INTERVIEW)[number]['key'];

const listOf = (s: string) =>
  s
    .split(/,|\band\b|\bor\b|;/i)
    .map((x) => x.trim())
    .filter((x) => x.length > 1)
    .slice(0, 8);

const NUM_WORDS: Record<string, number> = { zero: 0, none: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };

/** First number in speech: "3", "three years". */
export function firstNumber(s: string): number | null {
  const d = /\d+/.exec(s.replace(/,/g, ''));
  if (d) return Number(d[0]);
  const w = s.toLowerCase().split(/\s+/).find((x) => x in NUM_WORDS);
  return w ? NUM_WORDS[w] : null;
}

/** Turns one spoken answer into a profile patch. `money` reads "150 thousand naira" style amounts. */
export function answerToPatch(key: InterviewKey, said: string, money: (s: string) => number): Record<string, unknown> {
  const s = said.trim();
  if (/^(skip|pass|no idea|i don'?t know)$/i.test(s)) return {};
  switch (key) {
    case 'roles':
    case 'skills':
      return { [key]: listOf(s) };
    case 'experienceYears':
      return { experienceYears: firstNumber(s) };
    case 'minPay': {
      const n = money(s);
      return { minPay: n || null };
    }
    case 'location':
      return /\b(anywhere|home|remote)\b/i.test(s) ? { location: '', remoteOk: true } : { location: s.replace(/^(in|at)\s+/i, '') };
    default:
      return { [key]: s };
  }
}

const STATE_WORDS: Record<string, string> = {
  found: 'Not started',
  drafted: 'Letter written',
  confirmed: 'Ready to send',
  sent: 'Sent, waiting for a reply',
  replied: 'They replied',
  interview: 'Interview!',
  offer: 'Job offer!',
  rejected: 'Not this time',
  skipped: 'Skipped',
};
export const stateWords = (s: string) => STATE_WORDS[s] ?? s;
