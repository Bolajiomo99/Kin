import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GIFTS, anotherStory, giftOfDay, giftsFor, rainWav } from '../src/lib/surprisesPure.ts';
import { SHOP, buy } from '../src/lib/everydayPure.ts';

test('the gift is the same all day and treats unlock more', () => {
  assert.equal(giftOfDay('2026-11-28', []).id, giftOfDay('2026-11-28', []).id);
  assert.ok(giftsFor([]).every((g) => !g.pack));
  assert.ok(giftsFor(['jokes-1']).some((g) => g.kind === 'joke'));
  assert.equal(anotherStory('2026-11-28', [], 0).kind, 'story');
  assert.equal(new Set(GIFTS.map((g) => g.id)).size, GIFTS.length);
});

test('every shop treat has something behind it', () => {
  const packs = new Set(GIFTS.map((g) => g.pack).filter(Boolean));
  for (const item of SHOP) assert.ok(packs.has(item.id) || item.id === 'rain' || item.id === 'riddles-2', item.id);
  const r = buy(50, [], SHOP[0]);
  assert.ok(r.ok);
});

test('rain is a real wav', () => {
  const w = rainWav(1);
  assert.equal(String.fromCharCode(...w.slice(8, 12)), 'WAVE');
  assert.equal(w.length, 44 + 16000 * 2);
});
