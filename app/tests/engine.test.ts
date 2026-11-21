/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLOOR, feed, greet, levelOf, levelProgress, moodOf, newPet, play, stageOf, tick, xpForLevel, helped } from '../src/pet/engine.ts';

const H = 3_600_000;
const t0 = Date.UTC(2026, 0, 1, 9);

test('levels grow a little harder each time', () => {
  assert.equal(levelOf(0), 1);
  assert.equal(levelOf(xpForLevel(2)), 2);
  assert.equal(levelOf(xpForLevel(2) - 1), 1);
  assert.ok(xpForLevel(5) - xpForLevel(4) > xpForLevel(3) - xpForLevel(2));
  assert.ok(levelProgress(xpForLevel(3)) === 0);
});

test('stages follow levels: egg, hatchling, young, grown', () => {
  assert.equal(stageOf(0), 'egg');
  assert.equal(stageOf(xpForLevel(2)), 'hatchling');
  assert.equal(stageOf(xpForLevel(5)), 'young');
  assert.equal(stageOf(xpForLevel(12)), 'grown');
});

test('a week away never drops stats below the floor', () => {
  const s = tick(newPet(t0), t0 + 7 * 24 * H);
  assert.ok(s.hunger >= FLOOR && s.energy >= FLOOR && s.joy >= FLOOR);
});

test('long absence counts the same as ten hours', () => {
  const a = tick(newPet(t0), t0 + 10 * H);
  const b = tick(newPet(t0), t0 + 200 * H);
  assert.deepEqual({ ...a, lastTick: 0 }, { ...b, lastTick: 0 });
});

test('coming back after a long time makes Kin happy, not sad', () => {
  const s = newPet(t0);
  const { state, missed } = greet(s, t0 + 48 * H);
  assert.equal(missed, true);
  assert.equal(moodOf(state, 12, { missed }), 'missedYou');
  assert.ok(state.joy >= FLOOR + 15);
});

test('feeding fills hunger, and a full fox says no thanks', () => {
  let s = { ...newPet(t0), hunger: 40 };
  s = feed(s, 'fish', t0).state;
  assert.equal(s.hunger, 70);
  const full = feed({ ...s, hunger: 98 }, 'berry', t0);
  assert.equal(full.full, true);
});

test('time never goes backwards', () => {
  const s = newPet(t0);
  assert.equal(tick(s, t0 - H), s);
});

test('sleeping restores energy and wakes up when full', () => {
  const s = tick({ ...newPet(t0), energy: 40, asleep: true }, t0 + 6 * H);
  assert.equal(s.energy, 100);
  assert.equal(s.asleep, false);
});

test('moods', () => {
  const base = newPet(t0);
  assert.equal(moodOf({ ...base, hunger: 30 }, 12), 'hungry');
  assert.equal(moodOf(base, 2), 'sleepy');
  assert.equal(moodOf({ ...base, joy: 90, energy: 90 }, 12), 'playful');
  assert.equal(moodOf(base, 12, { leveledUp: true }), 'proud');
});

test('playing and helping give xp', () => {
  const s = newPet(t0);
  assert.ok(play(s, 1, t0).xp > play(s, 0, t0).xp);
  assert.equal(helped(s, 5).xp, 5);
});
