/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULES, flap, newFlight, points, step, speedAt, gapAt, type Flight } from '../src/games/flight.ts';

const run = (s: Flight, secs: number, tapEvery?: number) => {
  let t = 0;
  let last = 0;
  while (t < secs && !s.over) {
    if (tapEvery && t - last >= tapEvery) {
      s = flap(s);
      last = t;
    }
    s = step(s, 1 / 60);
    t += 1 / 60;
  }
  return s;
};

test('Kin hovers and waits until the first tap', () => {
  const s = run(newFlight(360, 700, 1), 3);
  assert.equal(s.over, false);
  assert.equal(s.pillars.length, 0);
});

test('without tapping, Kin glides down and lands on the grass', () => {
  const s = run(flap(newFlight(360, 700, 1)), 5);
  assert.equal(s.over, true);
  assert.equal(s.score, 0);
});

test('towers appear after a calm start and move left', () => {
  let s = flap(newFlight(360, 700, 7));
  s = run(s, RULES.firstPillarAfter + 0.1, 0.35);
  assert.ok(s.pillars.length >= 1);
  const x0 = s.pillars[0].x;
  s = step(flap(s), 1 / 60);
  assert.ok(s.pillars[0].x < x0);
});

test('flying straight through a gap scores a point', () => {
  let s = flap(newFlight(360, 700, 3));
  s = { ...s, t: 5, pillars: [{ id: 1, x: s.kinX + 30, gapY: s.y, gap: 400, passed: false }] };
  for (let i = 0; i < 90 && !s.over; i++) s = step({ ...s, vy: 0, y: s.pillars[0]?.gapY ?? s.y }, 1 / 60);
  assert.equal(s.over, false);
  assert.equal(s.score, 1);
});

test('the moon bubble saves Kin from one bump', () => {
  let s = flap(newFlight(360, 700, 3));
  s = { ...s, t: 5, shield: true, pillars: [{ id: 1, x: s.kinX - 10, gapY: 100, gap: 60, passed: false }] };
  s = step(s, 1 / 60);
  assert.equal(s.over, false);
  assert.equal(s.shield, false);
});

test('stars count towards the final points', () => {
  let s = flap(newFlight(360, 700, 3));
  s = { ...s, t: 0.5, pickups: [{ id: 1, x: s.kinX, y: s.y, kind: 'star', taken: false }] };
  s = step(s, 1 / 60);
  assert.equal(s.stars, 1);
  assert.equal(points(s), 1);
});

test('speed and gap change gently and stay fair', () => {
  assert.equal(speedAt(0), 150);
  assert.equal(speedAt(1000), 235);
  assert.ok(gapAt(1000, 700) >= 700 * 0.22);
});
