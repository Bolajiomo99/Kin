/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/pet/garden.ts';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();

test('days together counts calendar days and starts at 1', () => {
  assert.equal(G.daysTogether(at(2026, 11, 1, 23), at(2026, 11, 1, 23)), 1);
  assert.equal(G.daysTogether(at(2026, 11, 1, 23), at(2026, 11, 2, 1)), 2);
  assert.equal(G.daysTogether(at(2026, 11, 1), at(2026, 11, 23)), 23);
});

test('daily gift grows over a week and never resets when you skip days', () => {
  assert.equal(G.giftFor(1).stars, 10);
  assert.equal(G.giftFor(7).stars, 40);
  assert.equal(G.giftFor(7).treat, 'moonCake');
  assert.equal(G.giftFor(8).stars, 10);
  assert.equal(G.giftFor(7).sticker, 'firstWeek');
  assert.equal(G.giftFor(14).sticker, undefined);
  const d = at(2026, 11, 28);
  assert.equal(G.canClaimGift(null, d), true);
  assert.equal(G.canClaimGift(G.dayKey(d), d), false);
  assert.equal(G.canClaimGift(G.dayKey(d), at(2026, 11, 29)), true);
});

test('three quests a day, always one game, always the same for that day', () => {
  for (let i = 1; i <= 60; i++) {
    const day = G.dayKey(at(2026, 10, 1) + i * 86_400_000);
    const q = G.questsFor(day);
    assert.equal(q.length, 3);
    assert.equal(new Set(q.map((x) => x.id)).size, 3);
    assert.equal(q.filter((x) => ['flight', 'catch', 'match'].includes(x.event)).length, 1);
    assert.deepEqual(G.questsFor(day), q);
  }
});

test('quest progress caps at the target, claims once, and a new day starts fresh', () => {
  const now = at(2026, 11, 28);
  const day = G.dayKey(now);
  const [first] = G.questsFor(day);
  let q = G.freshQuests(day);
  for (let i = 0; i < 10; i++) q = G.questProgress(q, first.event, now);
  assert.equal(q.progress[first.id], first.target);
  const c = G.claimQuest(q, first.id, now);
  assert.equal(c.stars, first.stars);
  assert.equal(G.claimQuest(c.state, first.id, now).stars, 0);
  const tomorrow = G.questProgress(c.state, 'pat', at(2026, 11, 29));
  assert.equal(tomorrow.day, G.dayKey(at(2026, 11, 29)));
  assert.deepEqual(tomorrow.claimed, []);
});

test('an unfinished quest gives nothing', () => {
  const now = at(2026, 11, 28);
  const [first] = G.questsFor(G.dayKey(now));
  assert.equal(G.claimQuest(G.freshQuests(G.dayKey(now)), first.id, now).stars, 0);
});

test('games always give a few stars and never too many', () => {
  assert.equal(G.starsForGame('flight', 0), 2);
  assert.equal(G.starsForGame('flight', 30), 10);
  assert.equal(G.starsForGame('catch', 10_000), 60);
  assert.ok(G.gameScore('flight', 100) <= 1);
});

test('shop checks level, stars and ownership', () => {
  assert.deepEqual(G.canBuy('flowerPot', 10, 1, []), { ok: false, reason: 'stars' });
  assert.deepEqual(G.canBuy('telescope', 9999, 1, []), { ok: false, reason: 'level' });
  assert.deepEqual(G.canBuy('flowerPot', 100, 1, ['flowerPot']), { ok: false, reason: 'owned' });
  assert.deepEqual(G.canBuy('flowerPot', 100, 1, []), { ok: true, stars: 40 });
});

test('decor stays on the ground', () => {
  assert.deepEqual(G.clampSpot(-1, 0), { x: 0.08, y: 0.4 });
  assert.deepEqual(G.clampSpot(2, 2), { x: 0.92, y: 0.9 });
});

test('stickers unlock from what you do together', () => {
  const stats: G.Stats = { totals: { feed: 1 }, best: { flight: 12 }, level: 1, days: 1, owned: 0, photos: 0 };
  const got = G.newStickers(stats, ['hello']);
  assert.ok(got.includes('firstSnack'));
  assert.ok(got.includes('flyer'));
  assert.ok(!got.includes('skyHigh'));
  assert.ok(!got.includes('hello'));
});

test('the diary is always kind, even on a quiet day', () => {
  assert.deepEqual(G.diaryLines({}, 'Bolaji'), ['A quiet day. I watched the moon and thought of you.']);
  const lines = G.diaryLines({ feed: 3, flight: 1 }, 'Bolaji');
  assert.ok(lines[0].includes('3 snacks'));
  assert.ok(lines.join(' ').includes('moon clouds'));
});

test('the sky follows the hour', () => {
  assert.equal(G.skyAt(6), 'dawn');
  assert.equal(G.skyAt(12), 'day');
  assert.equal(G.skyAt(18), 'dusk');
  assert.equal(G.skyAt(23), 'night');
  assert.equal(G.skyAt(2), 'night');
});
