/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fallDetector, metres, rhythmMatches, routeWish, shakeDetector, spokenAmount, spokenDigits } from '../src/lib/sightPure.ts';

test('spoken wishes open the right Kin Sight screen', () => {
  assert.deepEqual(routeWish('How much money is this?'), { pathname: '/sight/look', params: { mode: 'money' } });
  assert.deepEqual(routeWish('read this letter for me'), { pathname: '/sight/look', params: { mode: 'read' } });
  assert.deepEqual(routeWish('help me please'), { pathname: '/sight/sos', params: { kind: 'sos' } });
  assert.deepEqual(routeWish('send money to my sister'), { pathname: '/sight/money' });
  assert.deepEqual(routeWish('open youtube on my laptop'), { laptop: 'open youtube on my laptop' });
  assert.equal((routeWish('take me to the nearest pharmacy') as { pathname: string }).pathname, '/sight/walk');
  assert.deepEqual(routeWish('tell me a story'), { pathname: '/sight/today' });
  assert.deepEqual(routeWish('find me a job please'), { pathname: '/sight/jobs' });
  assert.deepEqual(routeWish("what's my balance"), { pathname: '/sight/money-care' });
  assert.deepEqual(routeWish("let's play a game"), { pathname: '/sight/games' });
  assert.equal(routeWish('what is the capital of France'), null);
});

test('numbers said out loud', () => {
  assert.equal(spokenDigits('zero eight one two three four five six seven eight'), '0812345678');
  assert.equal(spokenDigits('0123 456 789'), '0123456789');
  assert.equal(spokenAmount('five thousand naira'), 5000);
  assert.equal(spokenAmount('₦2,500'), 2500);
  assert.equal(spokenAmount('send 3k'), 3000);
  assert.equal(spokenAmount('two hundred'), 200);
});

test('secret tap rhythm matches with human wobble only', () => {
  const mine = [300, 300, 700, 300];
  assert.ok(rhythmMatches(mine, [340, 260, 760, 330]));
  assert.ok(!rhythmMatches(mine, [700, 300, 300, 300]));
  assert.ok(!rhythmMatches(mine, [300, 300, 700]));
});

test('a fall is free fall then a hit; three hard shakes is SOS', () => {
  const fall = fallDetector();
  assert.equal(fall(1, 0), false);
  assert.equal(fall(0.2, 100), false);
  assert.equal(fall(3.2, 500), true);
  assert.equal(fall(3.2, 900), false, 'a hit alone is not a fall');
  const shake = shakeDetector();
  assert.equal(shake(3, 0), false);
  assert.equal(shake(3, 100), false, 'one long jolt counts once');
  assert.equal(shake(3, 600), false);
  assert.equal(shake(3, 1200), true);
});

test('walking distance', () => {
  const d = metres({ lat: 6.5244, lon: 3.3792 }, { lat: 6.5254, lon: 3.3792 });
  assert.ok(d > 105 && d < 117);
});
