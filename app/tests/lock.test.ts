import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openWhenLocked, wakeTarget, withoutName } from '../src/lib/lockPure.ts';
import { routeWish } from '../src/lib/sightPure.ts';

const pathOf = (said: string) => {
  const r = routeWish(said);
  return r && 'pathname' in r ? r.pathname : '';
};

test('every "Hey Kin" is a new visit, and other links are left alone', () => {
  assert.equal(wakeTarget('kin://chat?voice=1', 5), '/hey?at=5');
  assert.equal(wakeTarget('/chat?voice=1', 6), '/hey?at=6');
  assert.notEqual(wakeTarget('kin://chat?voice=1', 5), wakeTarget('kin://chat?voice=1', 6));
  for (const x of ['kin://chat', 'kin://sight/sos?kind=sos&auto=1', 'kin://sight/money?ref=1', 'kin://helper?do=draft', 'kin://mychat?voice=1']) assert.equal(wakeTarget(x), null, x);
});

test('on a locked phone help opens, and money and private pages do not', () => {
  for (const said of ['help me', 's o s', 'read this', 'how much money is this', "what's around me", 'will it rain', 'find the light']) assert.ok(openWhenLocked(pathOf(said)), `${said} -> ${pathOf(said)}`);
  for (const said of ['send money', 'my balance', 'my business', 'open my diary', 'my medicine', 'take me home', 'my places', 'my people', 'settings', 'turn off hey kin', 'my voice', 'find me a job']) assert.ok(!openWhenLocked(pathOf(said)), `${said} -> ${pathOf(said)}`);
  for (const p of ['/', '/sight', '/chat', '/settings', '/account/sign-in', '/voice/wake', '/sight/sos/../money']) assert.ok(!openWhenLocked(p), p);
});

test('the name is dropped from what was said', () => {
  assert.equal(withoutName('Hey Kin, what time is it'), 'what time is it');
  assert.equal(withoutName('hey kin'), '');
  assert.equal(withoutName('call Mama'), 'call Mama');
});
