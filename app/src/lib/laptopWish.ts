import { quickAsk } from '@/brain/agent';
import { parseJob, PLAN_SYSTEM, useLaptop, type Job } from './laptop';

export type WishResult = { ok: true; say: string; note: string | null; itemId: string } | { ok: false; say: string; needsYes?: Job };

/**
 * "Tell my laptop to…": plans one job from plain words and sends it. Shutting down or
 * restarting comes back as `needsYes` so the screen (or voice) can ask first.
 */
export async function laptopWish(text: string, opts: { confirmed?: boolean } = {}): Promise<WishResult> {
  const plan = parseJob(await quickAsk([{ type: 'text', text }], { system: PLAN_SYSTEM, effort: 'low', maxTokens: 2000 }));
  if ('refuse' in plan) return { ok: false, say: plan.refuse };
  const { say, ...rest } = plan as Job & { say?: string; confirmed?: boolean };
  let job = rest as Job;
  if (job.do === 'shutdown' || job.do === 'restart') {
    if (!opts.confirmed) return { ok: false, say: job.do === 'shutdown' ? 'Shut down the laptop?' : 'Restart the laptop?', needsYes: { do: job.do, confirmed: true } };
    job = { do: job.do, confirmed: true };
  }
  const r = await useLaptop.getState().job(job);
  return { ok: true, say: say || 'On it.', note: r.note, itemId: r.item.id };
}
