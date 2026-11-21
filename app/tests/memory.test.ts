/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { forgetOld, open, seal, search, type Memory } from '../src/brain/memcrypt.ts';

const key = new Uint8Array(randomBytes(32));

test('seal and open round trip, and nothing readable is left', () => {
  const s = seal(key, new Uint8Array(randomBytes(24)), 'Bolaji loves jollof');
  assert.ok(!s.includes('jollof'));
  assert.equal(open(key, s), 'Bolaji loves jollof');
});

test('wrong key cannot open', () => {
  const s = seal(key, new Uint8Array(randomBytes(24)), 'secret');
  assert.throws(() => open(new Uint8Array(randomBytes(32)), s));
});

test('tampering is caught', () => {
  const s = seal(key, new Uint8Array(randomBytes(24)), 'secret');
  const bad = s.slice(0, -2) + (s.endsWith('00') ? '11' : '00');
  assert.throws(() => open(key, bad));
});

const m = (id: string, text: string, lastUsed: number): Memory => ({ id, text, kind: 'fact', createdAt: 0, lastUsed });

test('search finds by words', () => {
  const mems = [m('1', 'Mum birthday is 3 March', 1), m('2', 'Likes jollof rice', 2), m('3', 'Works at a bank', 3)];
  assert.deepEqual(search(mems, "when is mum's birthday?").map((x) => x.id), ['1']);
  assert.equal(search(mems, '').length, 3);
});

test('old unused memories are forgotten only when asked', () => {
  const now = 100 * 86_400_000;
  const mems = [m('1', 'a', now - 40 * 86_400_000), m('2', 'b', now)];
  assert.equal(forgetOld(mems, 0, now).length, 2);
  assert.deepEqual(forgetOld(mems, 30, now).map((x) => x.id), ['2']);
});
