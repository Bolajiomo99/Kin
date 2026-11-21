import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { checkPassword, hashPassword, seal, signToken, unseal, verifyToken } from '../src/crypto.ts';

test('passwords hash and check', async () => {
  const h = await hashPassword('correct horse');
  assert.ok(!h.includes('correct'));
  assert.equal(await checkPassword('correct horse', h), true);
  assert.equal(await checkPassword('wrong horse', h), false);
  assert.equal(await checkPassword('x', 'garbage'), false);
});

test('tokens verify, expire and reject tampering', () => {
  const t = signToken({ sub: 'u1' }, 'secret', 60, 1_000_000);
  assert.equal(verifyToken<{ sub: string }>(t, 'secret', 1_000_000)?.sub, 'u1');
  assert.equal(verifyToken(t, 'other', 1_000_000), null);
  assert.equal(verifyToken(t, 'secret', 1_000_000 + 61_000), null);
  const [h, , s] = t.split('.');
  const forged = `${h}.${Buffer.from(JSON.stringify({ sub: 'admin', exp: 9e9 })).toString('base64url')}.${s}`;
  assert.equal(verifyToken(forged, 'secret', 1_000_000), null);
});

test('refresh tokens seal and unseal', () => {
  const key = randomBytes(32).toString('hex');
  const s = seal('1//refresh-token', key);
  assert.ok(!s.includes('refresh'));
  assert.equal(unseal(s, key), '1//refresh-token');
  assert.throws(() => unseal(s, randomBytes(32).toString('hex')));
});
