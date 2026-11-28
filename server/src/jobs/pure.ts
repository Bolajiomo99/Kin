// The job helper's thinking part: how well a job fits the person, spotting scam jobs, the steps an
// application goes through (it can never be sent without the person's yes), and reading replies.

export type JobProfile = {
  name: string;
  /** Kinds of work they want, in their words: "customer care", "teaching". */
  roles: string[];
  skills: string[];
  location: string;
  remoteOk: boolean;
  /** Lowest monthly pay in naira they'd take, if they said. */
  minPay: number | null;
  languages: string[];
  /** A few lines about them, used in letters. */
  about: string;
  experienceYears: number | null;
  education: string;
  /** Their CV as plain text, once Kin has written it with them. */
  cv: string;
  email: string | null;
  phone: string | null;
};

export const emptyProfile = (): JobProfile => ({ name: '', roles: [], skills: [], location: '', remoteOk: true, minPay: null, languages: ['English'], about: '', experienceYears: null, education: '', cv: '', email: null, phone: null });

export type Job = {
  id: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  snippet: string;
  link: string;
  source: string;
  updated: string | null;
  type: string;
};

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9+#\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
const STOP = new Set(['and', 'the', 'for', 'with', 'job', 'jobs', 'work', 'officer', 'staff', 'nigeria', 'lagos', 'are', 'you', 'our', 'will', 'who', 'have', 'from', 'this', 'that']);

/** Monthly naira from text like "₦180,000 a month", "NGN 150k - 200k", "2.4M per annum". */
export function monthlyPay(salary: string): number | null {
  const t = salary.toLowerCase().replace(/,/g, '');
  const m = /(\d+(?:\.\d+)?)\s*(k|m|million)?/.exec(t);
  if (!m) return null;
  let n = Number(m[1]) * (m[2] === 'k' ? 1000 : m[2] === 'm' || m[2] === 'million' ? 1_000_000 : 1);
  if (/(annum|year|yearly|annual|p\.a)/.test(t)) n /= 12;
  else if (/(week|weekly)/.test(t)) n *= 4.3;
  else if (/(day|daily)/.test(t)) n *= 22;
  if (/usd|\$/.test(t)) return null;
  return n >= 5000 ? Math.round(n) : null;
}

const KIND_WORDS = ['remote', 'work from home', 'hybrid', 'inclusive', 'disability', 'accessible', 'equal opportunity', 'screen reader', 'assistive'];

/** 0–100: how well a job fits. Kind (accessible, remote) employers get a small lift. */
export function scoreJob(job: Job, p: JobProfile, now = Date.now()): { score: number; why: string[] } {
  const why: string[] = [];
  const title = words(job.title);
  const text = new Set(words(`${job.title} ${job.snippet} ${job.type}`));
  let score = 0;
  const roleHit = p.roles.some((r) => {
    const rw = words(r);
    return rw.length > 0 && rw.every((w) => title.includes(w) || text.has(w));
  });
  const rolePart = p.roles.some((r) => words(r).some((w) => title.includes(w)));
  if (roleHit) {
    score += 40;
    why.push('the kind of work you want');
  } else if (rolePart) score += 22;
  const skillHits = p.skills.filter((sk) => words(sk).some((w) => text.has(w)));
  if (p.skills.length) {
    score += Math.round(30 * Math.min(1, skillHits.length / Math.min(3, p.skills.length)));
    if (skillHits.length) why.push(`uses ${skillHits.slice(0, 2).join(' and ')}`);
  }
  const low = `${job.location} ${job.snippet} ${job.type}`.toLowerCase();
  const remote = /remote|work from home|hybrid/.test(low);
  if (p.location && job.location.toLowerCase().includes(p.location.toLowerCase())) {
    score += 15;
    why.push(`in ${p.location}`);
  } else if (remote && p.remoteOk) {
    score += 15;
    why.push('you can work from home');
  }
  const pay = monthlyPay(job.salary);
  if (pay && p.minPay) {
    if (pay >= p.minPay) {
      score += 10;
      why.push('pays what you asked');
    } else score -= 10;
  } else score += 4;
  if (job.updated) {
    const days = (now - Date.parse(job.updated)) / 86_400_000;
    if (days <= 7) score += 5;
    else if (days > 45) score -= 10;
  }
  if (KIND_WORDS.some((w) => low.includes(w))) {
    score += 6;
    why.push('a kind, inclusive employer');
  }
  return { score: Math.max(0, Math.min(100, score)), why };
}

export const fitWords = (score: number) => (score >= 70 ? 'Very well' : score >= 50 ? 'Well' : score >= 35 ? 'A little' : 'Not much');

const FEE = /\b(processing|registration|application|training|medical|form|clearance|uniform|onboarding)\s+fee\b|\bpay\s+(?:a|the)?\s*(?:fee|deposit|₦|ngn|n\d)|\brefundable\b|\bdeposit\s+of\b/i;
const CHAT_ONLY = /\b(whatsapp|telegram)\b.*\b(only|apply|send|contact)\b|\bapply\s+(?:via|on|through)\s+(?:whatsapp|telegram)\b/i;
const NO_INTERVIEW = /\b(no interview|no experience needed.*(earn|₦)|earn ₦?\d[\d,]* (?:daily|per day|weekly))\b/i;
const FREE_MAIL = /@(gmail|yahoo|outlook|hotmail)\.com/i;
const BIG_NAMES = /\b(bank|shell|chevron|mtn|nnpc|dangote|un|unicef|who|cbn)\b/i;

/** Scam signs. Real jobs never ask you to pay. */
export function scamCheck(job: Pick<Job, 'title' | 'company' | 'snippet' | 'salary'>): { scam: boolean; reasons: string[] } {
  const all = `${job.title} ${job.company} ${job.snippet} ${job.salary}`;
  const reasons: string[] = [];
  if (FEE.test(all)) reasons.push('asks you to pay a fee');
  if (CHAT_ONLY.test(all)) reasons.push('only wants you on WhatsApp or Telegram');
  if (NO_INTERVIEW.test(all)) reasons.push('promises easy money with no interview');
  if (FREE_MAIL.test(all) && BIG_NAMES.test(all)) reasons.push('a big company using a free email address');
  const pay = monthlyPay(job.salary);
  if (pay && pay > 3_000_000 && /\b(entry|no experience|graduate trainee|fresh)\b/i.test(all)) reasons.push('pay far too high for a new starter');
  return { scam: reasons.length > 0, reasons };
}

// ---- Applications

export type AppState = 'found' | 'drafted' | 'confirmed' | 'sent' | 'replied' | 'interview' | 'offer' | 'rejected' | 'skipped';
export type AppEvent =
  | { type: 'draft'; cv: string; letter: string }
  | { type: 'confirm'; method: string }
  | { type: 'sent'; via: 'email' | 'form'; to: string }
  | { type: 'reply'; kind: ReplyKind; summary: string; at?: string }
  | { type: 'skip'; why?: string }
  | { type: 'reopen' };

export type Application = {
  id: string;
  job: Job;
  state: AppState;
  cv: string;
  letter: string;
  /** When and how the person said yes (fingerprint, face, PIN). Required before sending. */
  confirmedAt: string | null;
  confirmedBy: string | null;
  sentAt: string | null;
  sentVia: 'email' | 'form' | null;
  sentTo: string | null;
  replies: { at: string; kind: ReplyKind; summary: string }[];
  updatedAt: string;
};

export const newApplication = (job: Job, now = new Date()): Application => ({
  id: job.id,
  job,
  state: 'found',
  cv: '',
  letter: '',
  confirmedAt: null,
  confirmedBy: null,
  sentAt: null,
  sentVia: null,
  sentTo: null,
  replies: [],
  updatedAt: now.toISOString(),
});

const CONFIRM_TTL = 15 * 60_000;

/** Moves an application on, or says why it can't. Sending needs a fresh yes (within 15 minutes) for this exact draft. */
export function step(a: Application, e: AppEvent, now = new Date()): { ok: true; app: Application } | { ok: false; reason: string } {
  const at = now.toISOString();
  const done = (patch: Partial<Application>) => ({ ok: true as const, app: { ...a, ...patch, updatedAt: at } });
  switch (e.type) {
    case 'draft':
      if (!['found', 'drafted', 'confirmed'].includes(a.state)) return { ok: false, reason: 'already_sent' };
      if (!e.cv.trim() || !e.letter.trim()) return { ok: false, reason: 'empty_draft' };
      // A changed draft needs a new yes.
      return done({ state: 'drafted', cv: e.cv, letter: e.letter, confirmedAt: null, confirmedBy: null });
    case 'confirm':
      if (a.state !== 'drafted' && a.state !== 'confirmed') return { ok: false, reason: 'nothing_to_confirm' };
      if (!['fingerprint', 'passkey', 'face', 'voice', 'rhythm', 'pin'].includes(e.method)) return { ok: false, reason: 'needs_proof' };
      return done({ state: 'confirmed', confirmedAt: at, confirmedBy: e.method });
    case 'sent':
      if (a.state !== 'confirmed' || !a.confirmedAt) return { ok: false, reason: 'needs_yes' };
      if (now.getTime() - Date.parse(a.confirmedAt) > CONFIRM_TTL) return { ok: false, reason: 'yes_expired' };
      return done({ state: 'sent', sentAt: at, sentVia: e.via, sentTo: e.to });
    case 'reply': {
      if (!['sent', 'replied', 'interview', 'offer', 'rejected'].includes(a.state)) return { ok: false, reason: 'not_sent' };
      const state: AppState = e.kind === 'interview' ? 'interview' : e.kind === 'offer' ? 'offer' : e.kind === 'rejected' ? 'rejected' : a.state === 'sent' ? 'replied' : a.state;
      return done({ state, replies: [...a.replies, { at: e.at ?? at, kind: e.kind, summary: e.summary.slice(0, 400) }] });
    }
    case 'skip':
      if (['sent', 'replied', 'interview', 'offer'].includes(a.state)) return { ok: false, reason: 'already_sent' };
      return done({ state: 'skipped' });
    case 'reopen':
      if (a.state !== 'skipped') return { ok: false, reason: 'not_skipped' };
      return done({ state: a.cv ? 'drafted' : 'found', confirmedAt: null, confirmedBy: null });
  }
}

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

/** Where to send an application: an email address in the job text, else the job's own page. */
export function applyRoute(job: Job): { via: 'email'; to: string } | { via: 'form'; to: string } {
  const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(job.snippet)?.[0];
  return email ? { via: 'email', to: email } : { via: 'form', to: job.link };
}

/** The job read out loud, short. */
export function jobSpeech(job: Job, score: number) {
  const pay = monthlyPay(job.salary);
  return `${job.title}${job.company ? ` at ${job.company}` : ''}${job.location ? `, in ${job.location}` : ''}.${pay ? ` About ${pay.toLocaleString('en-NG')} naira a month.` : ''} It fits you ${fitWords(score).toLowerCase()}.`;
}
