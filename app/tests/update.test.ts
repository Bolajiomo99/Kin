/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AWAY_MS, LATER_MS, canSwitch, isHidden, megabytes, newerRelease } from '../src/lib/updatePure.ts';
import { differences, nativeConfig, simplify } from '../scripts/native-match.mjs';

const file = (build: number) => ({ build, url: 'https://github.com/Bolajiomo99/kin-releases/releases/download/x/kin-full.apk', size: 181_779_714, sha256: 'a'.repeat(64) });

test('only a newer app file for the same kind of build is offered', () => {
  const json = { full: file(19), fullplus: file(20) };
  assert.equal(newerRelease(json, 'full', 17)?.build, 19);
  assert.equal(newerRelease(json, 'fullplus', 18)?.build, 20);
  assert.equal(newerRelease(json, 'full', 19), null);
  assert.equal(newerRelease(json, 'full', 25), null);
});

test('a broken or strange release file is ignored', () => {
  assert.equal(newerRelease(null, 'full', 17), null);
  assert.equal(newerRelease({}, 'full', 17), null);
  assert.equal(newerRelease({ full: file(19) }, 'full', 0), null);
  assert.equal(newerRelease({ full: { ...file(19), url: 'https://example.com/kin.apk' } }, 'full', 17), null);
  assert.equal(newerRelease({ full: { ...file(19), sha256: '' } }, 'full', 17), null);
});

test('Kin restarts itself only after a break and on a calm screen', () => {
  assert.equal(canSwitch({ ready: true, awayMs: AWAY_MS, path: '/' }), true);
  assert.equal(canSwitch({ ready: false, awayMs: AWAY_MS, path: '/' }), false);
  assert.equal(canSwitch({ ready: true, awayMs: 1000, path: '/' }), false);
  for (const path of ['/chat', '/money', '/sight/sos', '/sight/walk', '/sight/money', '/voice/setup']) assert.equal(canSwitch({ ready: true, awayMs: AWAY_MS * 9, path }), false, path);
});

test('"Later" hides one build for two days', () => {
  const later = { build: 19, at: 1000 };
  assert.equal(isHidden(later, 19, 2000), true);
  assert.equal(isHidden(later, 20, 2000), false);
  assert.equal(isHidden(later, 19, 1000 + LATER_MS), false);
  assert.equal(isHidden(null, 19, 0), false);
  assert.equal(megabytes(181_779_714), 182);
});

test('native changes are noticed and JavaScript settings are not', () => {
  const cfg = (o: object) => JSON.stringify({ name: 'Kin', plugins: ['a'], android: { package: 'x' }, ...o });
  assert.equal(nativeConfig(cfg({ runtimeVersion: '1.0.0', extra: { a: 1 }, ios: { a: 1 } }), 'android'), nativeConfig(cfg({ runtimeVersion: { policy: 'fingerprint' } }), 'android'));
  const side = (plugins: string[], hash: string) => simplify([{ type: 'contents', id: 'expoConfig', contents: cfg({ plugins }) }, { type: 'dir', filePath: 'modules/kin-overlay/android', hash }], 'android');
  assert.deepEqual(differences(side(['a'], '1'), side(['a'], '1')), []);
  assert.deepEqual(differences(side(['a', 'b'], '1'), side(['a'], '1')), ['contents:expoConfig']);
  assert.deepEqual(differences(side(['a'], '2'), side(['a'], '1')), ['dir:modules/kin-overlay/android']);
});
