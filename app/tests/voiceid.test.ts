import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSamples, cosine, currentRole, mayDo, meanVector, pickThreshold, whoIsIt, type KnownVoice } from '../src/lib/voiceIdPure.ts';

const near = (base: number[], j: number) => base.map((x, i) => x + (i % 3 === j ? 0.08 : -0.03));
const me = [0.9, 0.1, 0.4, -0.2, 0.3, 0.05];
const other = [-0.3, 0.8, -0.1, 0.6, -0.4, 0.2];

test('cosine of the same voice is 1, different lengths are -1', () => {
  assert.ok(Math.abs(cosine(me, me) - 1) < 1e-9);
  assert.equal(cosine([1, 2], [1]), -1);
});

test('three samples of one voice agree; a stranger sample is the one to redo', () => {
  const ok = checkSamples([near(me, 0), near(me, 1), near(me, 2)]);
  assert.equal(ok.ok, true);
  const bad = checkSamples([near(me, 0), other, near(me, 2)]);
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.redo, 1);
});

test('threshold stays between 0.45 and 0.7', () => {
  assert.equal(pickThreshold(0.99), 0.7);
  assert.equal(pickThreshold(0.3), 0.45);
  assert.equal(pickThreshold(0.72), 0.6);
});

test('only known voices pass; family voices cannot touch money', () => {
  const voices: KnownVoice[] = [
    { name: 'Me', role: 'owner', vec: meanVector([me]), addedAt: 0 },
    { name: 'Mum', role: 'family', vec: other, addedAt: 0 },
  ];
  assert.equal(whoIsIt(near(me, 1), voices, 0.6)?.voice.name, 'Me');
  assert.equal(whoIsIt([0, 0, 0, 0, 0, 1], voices, 0.6), null);
  assert.equal(mayDo('family', 'money'), false);
  assert.equal(mayDo('family', 'chat'), true);
  assert.equal(mayDo(null, 'chat'), false);
  assert.equal(mayDo('owner', 'apply_job'), true);
  assert.equal(currentRole({ who: 'Mum', at: 1000 }, voices, 2000), 'family');
  assert.equal(currentRole({ who: 'Mum', at: 0 }, voices, 10 * 60_000), null);
});
