import { useSettings } from '@/state/settings';
import { useJobs } from '@/state/jobs';
import { tNow } from '@/i18n';
import { hasSession } from './api';
import { canEmail, findReplies, jobsApi } from './jobs';

// Once a day, when Kin Sight opens: look for new work and for employers who wrote back, so the
// person hears about it without having to ask. Quiet when there is nothing, or it did not work.

export async function morningNews(): Promise<string> {
  const today = new Date().toDateString();
  const { sight, set } = useSettings.getState();
  if (sight.jobsOn === today || !hasSession()) return '';
  const st = await jobsApi.status().catch(() => null);
  if (!st) return ''; // no internet: try again next time
  set({ sight: { ...useSettings.getState().sight, jobsOn: today } });
  if (!st.hasProfile) return '';
  const lines: string[] = [];
  if (canEmail()) {
    const { apps } = await jobsApi.apps().catch(() => ({ apps: [] }));
    const replies = await findReplies(apps.filter((a) => a.sentAt)).catch(() => []);
    if (replies.length) lines.push(tNow('{who} wrote back about your application. Say: check my job replies.', { who: replies[0].app.job.company || replies[0].app.job.title }));
  }
  const found = st.search ? await jobsApi.search().catch(() => null) : null;
  if (found?.best) lines.push(`${found.speech} ${tNow('Say: find me work, to hear more.')}`);
  if (lines.length) useJobs.getState().load().catch(() => {});
  return lines.join(' ');
}
