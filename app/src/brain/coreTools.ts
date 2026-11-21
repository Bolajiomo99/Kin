import { forget, recall, remember } from './memory';
import { registerTool, schema } from './tools';
import { useTasks } from '@/state/tasks';
import { usePet } from '@/state/pet';
import { levelOf, moodOf, stageOf } from '@/pet/engine';

const fmt = (ms: number | null) => (ms ? new Date(ms).toLocaleString() : 'no time');

registerTool<{ fact: string; kind: 'fact' | 'preference' | 'person' | 'date' | 'routine' }>({
  def: schema('remember', 'Save something worth knowing about the user for later (likes, people in their life, important dates, routines). Only save what they would be happy for you to remember.', {
    fact: { type: 'string', description: 'The fact in one short sentence, e.g. "Mum\'s birthday is 3 March".' },
    kind: { type: 'string', enum: ['fact', 'preference', 'person', 'date', 'routine'], description: 'What sort of memory this is.' },
  }),
  meta: { category: null, acts: false },
  describe: (a) => `Remember: "${a.fact}"`,
  run: async (a) => ((await remember(a.fact, a.kind)) ? 'Saved.' : 'Already knew that.'),
});

registerTool<{ query: string }>({
  def: schema('recall', 'Look up what you remember about the user. Use before answering personal questions.', {
    query: { type: 'string', description: 'Words to search for, e.g. "mum birthday".' },
  }),
  meta: { category: null, acts: false },
  describe: (a) => `Look up: ${a.query}`,
  run: async (a) => {
    const found = await recall(a.query);
    return found.length ? found.map((m) => `- [${m.id}] ${m.text}`).join('\n') : 'Nothing remembered about that.';
  },
});

registerTool<{ id: string }>({
  def: schema('forget', 'Forget one memory when the user asks you to. Get the id from recall first.', { id: { type: 'string', description: 'Memory id.' } }),
  meta: { category: null, acts: false },
  describe: () => 'Forget a memory',
  run: async (a) => (await forget(a.id), 'Forgotten.'),
});

registerTool<{ title: string; due_iso: string | null }>({
  def: schema('add_task', 'Add a to-do or a reminder. With due_iso it also pings the user at that time.', {
    title: { type: 'string', description: 'What to do, short.' },
    due_iso: { type: ['string', 'null'], description: 'When, as ISO 8601 with timezone offset, or null for no time.' },
  }),
  meta: { category: 'reminders', acts: true },
  describe: (a) => (a.due_iso ? `Remind you "${a.title}" at ${fmt(Date.parse(a.due_iso))}` : `Add task "${a.title}"`),
  run: async (a) => {
    const due = a.due_iso ? Date.parse(a.due_iso) : null;
    if (a.due_iso && Number.isNaN(due)) return 'Error: could not read that time.';
    const t = await useTasks.getState().add({ title: a.title, due, by: 'kin' });
    return `Added task ${t.id} (${fmt(t.due)}).`;
  },
});

registerTool<{ include_done: boolean }>({
  def: schema('list_tasks', "List the user's tasks and reminders.", { include_done: { type: 'boolean', description: 'Include finished ones.' } }),
  meta: { category: 'reminders', acts: false },
  describe: () => 'Look at your tasks',
  run: async (a) => {
    const ts = useTasks.getState().tasks.filter((t) => a.include_done || !t.done);
    return ts.length ? ts.map((t) => `- [${t.id}] ${t.done ? '(done) ' : ''}${t.title} · ${fmt(t.due)}`).join('\n') : 'No tasks.';
  },
});

registerTool<{ id: string }>({
  def: schema('complete_task', 'Mark a task done.', { id: { type: 'string', description: 'Task id from list_tasks.' } }),
  meta: { category: 'reminders', acts: true },
  describe: () => 'Tick off a task',
  run: async (a) => {
    const t = useTasks.getState().tasks.find((x) => x.id === a.id);
    if (!t) return 'Error: no task with that id.';
    if (!t.done) await useTasks.getState().toggle(a.id);
    usePet.getState().helped(3);
    return 'Done.';
  },
});

registerTool<Record<string, never>>({
  def: schema('pet_status', 'How you (Kin, the fox) are feeling right now: hunger, energy, joy, level and stage.', {}, []),
  meta: { category: null, acts: false },
  describe: () => 'Check how Kin feels',
  run: async () => {
    const p = usePet.getState();
    return JSON.stringify({ hunger: Math.round(p.hunger), energy: Math.round(p.energy), joy: Math.round(p.joy), level: levelOf(p.xp), stage: stageOf(p.xp), mood: moodOf(p, new Date().getHours()), asleep: p.asleep });
  },
});
