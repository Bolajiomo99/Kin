/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choreIn, STARTERS } from '../src/brain/freeChores.ts';
import { parseIntent } from '../src/brain/free.ts';

const noon = new Date(2027, 0, 5, 12, 0);

test('every starter works without a key', () => {
  assert.deepEqual(parseIntent(STARTERS[0]), { kind: 'hello' });
  assert.deepEqual(STARTERS.slice(1).map((s) => choreIn(s, noon)?.kind), ['remind', 'tasks', 'fact']);
});

test('reads reminder times', () => {
  const due = (s: string) => {
    const c = choreIn(s, noon);
    return c?.kind === 'remind' ? [c.title, new Date(c.due).toString().slice(8, 21)] : null;
  };
  assert.deepEqual(due('Hey Kin, remind me to drink water at 3pm'), ['drink water', '05 2027 15:00']);
  assert.deepEqual(due('remind me to pray at 6:30 am'), ['pray', '06 2027 06:30']);
  assert.deepEqual(due('Remind me to call mum tomorrow at 14:15'), ['call mum', '06 2027 14:15']);
  assert.deepEqual(due('remind me to check the rice in 20 minutes'), ['check the rice', '05 2027 12:20']);
  assert.equal(choreIn('remind me to sleep at 27', noon), null);
  assert.equal(choreIn('who is Wizkid', noon), null);
});
