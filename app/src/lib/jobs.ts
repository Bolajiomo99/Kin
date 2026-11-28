import { api } from './api';
import { quickAsk } from '@/brain/agent';
import { searchMail, sendMail, type MailSummary } from '@/services/gmail';
import { useGoogle } from '@/services/google';
import { classifyReply, type ReplyKind } from './jobsPure';

// The job helper on the phone: the server finds and keeps jobs; here Kin writes the CV and letters
// with its brain, sends from the person's own Gmail (only after their yes), and reads replies.

export type JobProfile = {
  name: string;
  roles: string[];
  skills: string[];
  location: string;
  remoteOk: boolean;
  minPay: number | null;
  languages: string[];
  about: string;
  experienceYears: number | null;
  education: string;
  cv: string;
  email: string | null;
  phone: string | null;
};
export type Job = { id: string; title: string; company: string; location: string; salary: string; snippet: string; link: string; source: string; updated: string | null; type: string };
export type Match = Job & { score: number; why: string[]; scam: string[]; foundAt: string };
export type AppState = 'found' | 'drafted' | 'confirmed' | 'sent' | 'replied' | 'interview' | 'offer' | 'rejected' | 'skipped';
export type Application = {
  id: string;
  job: Job;
  state: AppState;
  cv: string;
  letter: string;
  confirmedAt: string | null;
  confirmedBy: string | null;
  sentAt: string | null;
  sentVia: 'email' | 'form' | null;
  sentTo: string | null;
  replies: { at: string; kind: ReplyKind; summary: string }[];
  updatedAt: string;
};
export type Route = { via: 'email' | 'form'; to: string };
export type AppEvent =
  | { type: 'draft'; cv: string; letter: string }
  | { type: 'confirm'; method: string }
  | { type: 'sent'; via: 'email' | 'form'; to: string }
  | { type: 'reply'; kind: ReplyKind; summary: string; at?: string }
  | { type: 'skip'; why?: string }
  | { type: 'reopen' };

export const jobsApi = {
  status: () => api<{ search: boolean; hasProfile: boolean; hasCv: boolean; lastSearch: string | null }>('/jobs/status'),
  profile: () => api<JobProfile>('/jobs/profile'),
  saveProfile: (p: Partial<JobProfile>) => api<JobProfile>('/jobs/profile', { method: 'PUT', body: p }),
  search: (q?: string) => api<{ fresh: Match[]; best: Match | null; speech: string }>('/jobs/search', { body: { q } }),
  matches: () => api<{ matches: Match[] }>('/jobs/matches'),
  skip: (id: string) => api(`/jobs/matches/${encodeURIComponent(id)}/skip`, { body: {} }),
  apps: () => api<{ apps: Application[] }>('/jobs/apps'),
  start: (jobId: string) => api<{ app: Application; route: Route }>('/jobs/apps', { body: { jobId } }),
  step: (id: string, e: AppEvent) => api<{ app: Application }>(`/jobs/apps/${encodeURIComponent(id)}/step`, { body: e }),
};

const ask = (system: string, text: string, maxTokens = 3000) => quickAsk([{ type: 'text', text }], { system, maxTokens, effort: 'medium' });

const WRITER = `You write job documents for a person in Nigeria, many of whom are blind or have low vision.
Plain text only (no markdown, no tables, no asterisks), so it reads well aloud and pastes anywhere.
Never invent jobs, schools, employers, dates or skills the person did not say. If something is missing, leave it out.
Never mention disability unless the person asked you to. Warm, confident, simple English.`;

/** A one-page CV from what the person told Kin. */
export function writeCv(p: JobProfile, extra = '') {
  return ask(
    WRITER,
    `Write a one-page CV.\nName: ${p.name}\nPhone: ${p.phone ?? ''}\nEmail: ${p.email ?? ''}\nLocation: ${p.location}\nWork wanted: ${p.roles.join(', ')}\nSkills: ${p.skills.join(', ')}\nLanguages: ${p.languages.join(', ')}\nYears of experience: ${p.experienceYears ?? 'not said'}\nEducation: ${p.education}\nAbout them, in their words: ${p.about}\n${extra}\nSections: name and contact, a short summary, skills, experience, education, languages.`,
  );
}

/** A short cover letter (or email body) for one job. */
export function writeLetter(p: JobProfile, job: Job) {
  return ask(
    WRITER,
    `Write a short cover letter email (under 200 words) for this job. Start with "Dear Hiring Manager," and end with the person's name and phone.\nJob: ${job.title} at ${job.company || 'the company'} (${job.location})\nAbout the job: ${job.snippet}\n\nThe person:\nName: ${p.name}\nSkills: ${p.skills.join(', ')}\nExperience: ${p.experienceYears ?? 'not said'} years\nAbout them: ${p.about}\nPhone: ${p.phone ?? ''}`,
    1500,
  );
}

/** One interview practice turn: a question, or feedback on an answer and the next question. */
export function practice(job: Job | null, history: { q: string; a: string }[]) {
  const past = history.map((h, i) => `Q${i + 1}: ${h.q}\nA${i + 1}: ${h.a}`).join('\n');
  return ask(
    'You are a kind interview coach in Nigeria. Speak in short sentences meant to be heard, not read. No markdown.',
    `${job ? `The job: ${job.title} at ${job.company}. ${job.snippet}` : 'A general job interview.'}\n${past ? `So far:\n${past}\n\nGive one line of praise and one tip on the last answer, then ask the next question.` : 'Ask the first interview question.'} After 5 questions, say well done and sum up the 2 best things they said.`,
    600,
  );
}

export const canEmail = () => useGoogle.getState().linked;

/** Sends the application from the person's Gmail with the CV in the body. Call only after the confirm step. */
export async function emailApplication(to: string, job: Job, letter: string, cv: string, name: string) {
  const subject = `Application: ${job.title}${name ? ` – ${name}` : ''}`;
  await sendMail({ to, subject, body: `${letter.trim()}\n\n---\nCV\n\n${cv.trim()}` });
  return subject;
}

/** Looks in Gmail for employer replies to sent applications. */
export async function findReplies(apps: Application[]): Promise<{ app: Application; mail: MailSummary; kind: ReplyKind }[]> {
  const out: { app: Application; mail: MailSummary; kind: ReplyKind }[] = [];
  for (const a of apps) {
    if (!a.sentAt || a.sentVia !== 'email' || !a.sentTo) continue;
    const after = Math.floor(Date.parse(a.sentAt) / 1000);
    const mails = await searchMail(`from:${a.sentTo} after:${after}`, 3).catch(() => []);
    for (const m of mails) {
      if (a.replies.some((r) => r.summary.includes(m.subject))) continue;
      out.push({ app: a, mail: m, kind: classifyReply(`${m.subject} ${m.snippet}`) });
    }
  }
  return out;
}
