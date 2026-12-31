import { Platform } from 'react-native';
import Anthropic from '@anthropic-ai/sdk';
import { getKey } from '@/lib/keys';
import { mayAskAi } from '@/lib/aiConsent';
import { API_URL, sessionToken } from '@/lib/api';
import { KinOverlay } from '../../modules/kin-overlay';
import { useSettings } from '@/state/settings';
import { usePet } from '@/state/pet';
import { moodOf } from '@/pet/engine';
import { decide, type Decision } from './policy';
import { activeTools, getTool, type KinTool } from './tools';
import { buildSystem, turnContext } from './prompt';
import { startOrContinue, useSession } from './session';
import { budgetState, useUsage } from './usage';
import { recall } from './memory';
import { useCredits } from '@/state/credits';
import './coreTools';
import './googleTools';
import './socialTools';
import './phoneTools';
import './laptopTools';

// One turn of conversation: send, run any tools (asking first when the rules say so), repeat until Kin answers.

type Msg = Anthropic.Beta.BetaMessageParam;

export const MODEL = 'claude-opus-5-5';
const MAX_STEPS = 8;

export type Approval = { tool: string; summary: string; reason: 'sensitive' | 'autonomy' | 'quiet' | 'harmless' | 'read' | 'off' };
export type TurnEvent = { type: 'tool'; name: string; summary: string; decision: Decision; ok?: boolean } | { type: 'thinking' };

export class KinError extends Error {
  constructor(public code: 'no_key' | 'no_credits' | 'bad_key' | 'budget' | 'offline' | 'busy' | 'refused' | 'no_consent' | 'error') {
    super(code);
  }
}

const isFull = () => KinOverlay?.isFullBuild() ?? false;

function inQuietHours(): boolean {
  const q = useSettings.getState().quiet;
  if (!q?.enabled || q.days[new Date().getDay()] === false) return false;
  const now = new Date();
  const m = now.getHours() * 60 + now.getMinutes();
  const [fh, fm] = q.from.split(':').map(Number);
  const [th, tm] = q.to.split(':').map(Number);
  const a = fh * 60 + fm;
  const b = th * 60 + tm;
  return a <= b ? m >= a && m < b : m >= a || m < b;
}

let client: Anthropic | null = null;
let clientKey = '';
let creditClient: Anthropic | null = null;
let creditToken = '';
async function getClient(viaCredits: boolean) {
  if (!(await mayAskAi())) throw new KinError('no_consent');
  if (viaCredits) {
    // No key of their own: our server answers with the owner's key and takes Kin credits.
    const t = sessionToken();
    if (!t) throw new KinError('no_credits');
    if (!creditClient || t !== creditToken) {
      creditClient = new Anthropic({ apiKey: null, authToken: t, baseURL: `${API_URL}/claude`, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 120_000 });
      creditToken = t;
    }
    return creditClient;
  }
  const key = await getKey();
  if (!key) throw new KinError('no_key');
  if (!client || key !== clientKey) {
    // The key belongs to the user and lives only on this phone, so calling from the app is intended.
    client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 120_000 });
    clientKey = key;
  }
  return client;
}

/** Whether Kin has a brain right now: the person's own key, or Kin credits. */
export async function brainRoute(): Promise<'key' | 'credits' | null> {
  if (await getKey()) return 'key';
  return useCredits.getState().canAsk() ? 'credits' : null;
}

/**
 * One quick question with no tools and no chat history: reading a photo, planning a laptop job,
 * the helper panel. Kin Sight answers go at the cheaper Kin Sight price.
 */
export async function quickAsk(
  content: Anthropic.Beta.BetaContentBlockParam[],
  opts: { system: string; effort?: 'low' | 'medium' | 'high'; maxTokens?: number; signal?: AbortSignal } ,
): Promise<string> {
  const route = await brainRoute();
  if (!route) throw new KinError('no_key');
  const credits = route === 'credits';
  if (!credits && budgetState() === 'over') throw new KinError('budget');
  const api = await getClient(credits);
  const sight = useSettings.getState().mode === 'sight';
  let res: Anthropic.Beta.BetaMessage;
  try {
    res = await api.beta.messages.create(
      {
        model: MODEL,
        max_tokens: opts.maxTokens ?? 8000,
        system: opts.system,
        messages: [{ role: 'user', content }],
        thinking: { type: 'adaptive' },
        output_config: { effort: opts.effort ?? 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      },
      { signal: opts.signal, headers: sight ? { 'x-kin-mode': 'sight' } : undefined },
    );
  } catch (e) {
    throw toKinError(e);
  }
  if (!credits) useUsage.getState().add(res.model ?? MODEL, res.usage);
  else useCredits.getState().refresh();
  if (res.stop_reason === 'refusal') throw new KinError('refused');
  return res.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
}

export async function runTurn(
  text: string,
  opts: { source?: 'chat' | 'voice' | 'overlay' | 'proactive'; ask: (a: Approval) => Promise<boolean>; onEvent?: (e: TurnEvent) => void; signal?: AbortSignal; viaCredits?: boolean },
): Promise<string> {
  const credits = !!opts.viaCredits;
  // The spending limit is for the person's own key; credits are prepaid.
  const overBudget = () => !credits && budgetState() === 'over';
  if (overBudget()) throw new KinError('budget');
  const api = await getClient(credits);
  const settings = useSettings.getState();
  const full = isFull();
  const tools = activeTools(full);
  const system = buildSystem(settings, full, Platform.OS === 'ios');
  const toolDefs: Anthropic.Beta.BetaToolUnion[] = [...strictCapped(tools), { type: 'web_search_20260209', name: 'web_search', max_uses: 3 }];
  const sig = `${system.length}:${hash(system)}:${tools.map((t) => t.def.name).sort().join(',')}`;

  const pet = usePet.getState();
  // On a locked phone anyone may be asking, so Kin answers without what it knows about its person,
  // and what is said there stays out of the ongoing chat.
  const locked = KinOverlay?.isLocked?.() ?? false;
  const mems = locked ? [] : await recall(text, 5).catch(() => []);
  const ctx = turnContext({ now: new Date(), mood: moodOf(pet, new Date().getHours()), hunger: pet.hunger, energy: pet.energy, memories: mems.map((m) => m.text), source: opts.source ?? 'chat' });

  const messages: Msg[] = [...(locked ? [] : startOrContinue(sig)), { role: 'user', content: [{ type: 'text', text: ctx }, { type: 'text', text }] }];
  const commit = () => void (locked || useSession.getState().set(sig, messages));
  let answer = '';

  for (let step = 0; step < MAX_STEPS; step++) {
    if (overBudget()) throw new KinError('budget');
    opts.onEvent?.({ type: 'thinking' });
    let res: Anthropic.Beta.BetaMessage;
    try {
      res = await api.beta.messages.create(
        {
          model: MODEL,
          max_tokens: 16000,
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          tools: toolDefs,
          messages,
          thinking: { type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } },
          output_config: { effort: settings.smartModel ? 'medium' : 'low' },
          betas: ['server-side-fallback-2026-07-01', 'thinking-binding-controls-2026-08-01'],
          fallbacks: 'default',
        },
        { signal: opts.signal, headers: settings.mode === 'sight' ? { 'x-kin-mode': 'sight' } : undefined },
      );
    } catch (e) {
      throw toKinError(e);
    }
    if (!credits) useUsage.getState().add(res.model ?? MODEL, res.usage);
    messages.push({ role: 'assistant', content: res.content as Anthropic.Beta.BetaContentBlockParam[] });

    const said = res.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim();
    if (said) answer = said;

    if (res.stop_reason === 'refusal') {
      commit();
      throw new KinError('refused');
    }
    if (res.stop_reason === 'pause_turn') continue;
    if (res.stop_reason !== 'tool_use') break;

    const calls = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const call of calls) results.push(await handleCall(call, settings, opts));
    messages.push({ role: 'user', content: results });
  }

  commit();
  return answer;
}

async function handleCall(
  call: Anthropic.Beta.BetaToolUseBlock,
  settings: ReturnType<typeof useSettings.getState>,
  opts: { ask: (a: Approval) => Promise<boolean>; onEvent?: (e: TurnEvent) => void },
): Promise<Anthropic.Beta.BetaToolResultBlockParam> {
  const result = (content: string, is_error = false): Anthropic.Beta.BetaToolResultBlockParam => ({ type: 'tool_result', tool_use_id: call.id, content, is_error });
  const tool = getTool(call.name);
  if (!tool) return result(`Unknown tool ${call.name}.`, true);
  const args = (call.input ?? {}) as Record<string, unknown>;
  let summary = call.name;
  try {
    summary = tool.describe(args);
  } catch {}

  const v = decide({ meta: tool.meta, args, autonomy: settings.autonomy, quiet: inQuietHours() });
  if (v.decision === 'block') {
    opts.onEvent?.({ type: 'tool', name: call.name, summary, decision: 'block', ok: false });
    return result('The user has turned this kind of action off in settings. Tell them, and that they can change it in Settings > Autonomy.', true);
  }
  // On the lock screen anyone can talk to Kin, so anything personal waits for the owner's PIN or fingerprint.
  if ((tool.meta.category || tool.meta.sensitive || PRIVATE_READS.has(call.name)) && KinOverlay?.isLocked?.()) {
    const unlocked = await KinOverlay.requestUnlock().catch(() => false);
    if (!unlocked) {
      opts.onEvent?.({ type: 'tool', name: call.name, summary, decision: 'block', ok: false });
      return result('The phone is locked and was not unlocked. Tell the user to unlock their phone so you can do this. You can still chat and answer general questions.', true);
    }
  }
  if (v.decision === 'ask') {
    opts.onEvent?.({ type: 'tool', name: call.name, summary, decision: 'ask' });
    const yes = await opts.ask({ tool: call.name, summary, reason: v.reason });
    if (!yes) {
      opts.onEvent?.({ type: 'tool', name: call.name, summary, decision: 'ask', ok: false });
      return result('The user said no. Do not try again; ask what they would like instead.', true);
    }
  }
  try {
    const out = await tool.run(args);
    opts.onEvent?.({ type: 'tool', name: call.name, summary, decision: v.decision, ok: !out.startsWith('Error') });
    if (tool.meta.acts) usePet.getState().helped(2);
    return result(out, out.startsWith('Error'));
  } catch (e) {
    opts.onEvent?.({ type: 'tool', name: call.name, summary, decision: v.decision, ok: false });
    return result(`Error: ${e instanceof Error ? e.message : 'something went wrong'}`, true);
  }
}

/**
 * The API allows at most 20 strict tools in one request. Keep strict checking for the tools that act
 * (send, call, post) and let the rest be plain.
 */
const MAX_STRICT = 20;
function strictCapped(tools: KinTool[]): Anthropic.Beta.BetaTool[] {
  const order = [...tools].sort((a, b) => Number(!!b.meta.acts) - Number(!!a.meta.acts));
  const keep = new Set(order.slice(0, MAX_STRICT).map((t) => t.def.name));
  return tools.map((t) => ({ ...(t.def as Anthropic.Beta.BetaTool), strict: keep.has(t.def.name) }));
}

/** Tools with no category that still show private things. */
const PRIVATE_READS = new Set(['recall', 'forget', 'find_saved']);

function toKinError(e: unknown): KinError {
  if (e instanceof Anthropic.APIError && e.status === 402) return new KinError('no_credits');
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new KinError('bad_key');
  if (e instanceof Anthropic.RateLimitError) return new KinError('busy');
  if (e instanceof Anthropic.APIConnectionError) return new KinError('offline');
  if (e instanceof Anthropic.InternalServerError) return new KinError('busy');
  return new KinError('error');
}

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
