/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, looksSensitive, type Autonomy, type Category } from '../src/brain/policy.ts';

const all = (a: Autonomy) => ({ email: a, calendar: a, social: a, messages: a, calls: a, reminders: a, phone: a }) as Record<Category, Autonomy>;

test('money always asks, even when everything is set to do it', () => {
  const v = decide({ meta: { category: 'messages', acts: true }, args: { to: 'Tunde', text: 'I have sent the transfer of ₦5,000' }, autonomy: all('do') });
  assert.deepEqual(v, { decision: 'ask', reason: 'sensitive' });
});

test('passwords and codes always ask', () => {
  for (const text of ['my password is hunter2', 'the OTP is 445566', 'here is the verification code', 'my PIN']) {
    assert.equal(decide({ meta: { category: 'email', acts: true }, args: { body: text }, autonomy: all('do') }).decision, 'ask', text);
  }
});

test('sensitive tools ask even with harmless looking args', () => {
  assert.equal(decide({ meta: { category: 'phone', acts: true, sensitive: true }, args: { app: 'x' }, autonomy: all('do') }).decision, 'ask');
});

test('even reading something sensitive asks', () => {
  assert.equal(decide({ meta: { category: 'email', acts: false }, args: { query: 'bank statement' }, autonomy: all('do') }).decision, 'ask');
});

test('a harmless Kin tool with sensitive words still asks (e.g. remembering a card number)', () => {
  assert.equal(decide({ meta: { category: null, acts: false }, args: { fact: 'card number 4111 1111' }, autonomy: all('do') }).decision, 'ask');
});

test('turned off means blocked', () => {
  assert.equal(decide({ meta: { category: 'calls', acts: true }, args: {}, autonomy: { ...all('do'), calls: 'never' } }).decision, 'block');
});

test('reading is fine without asking', () => {
  assert.deepEqual(decide({ meta: { category: 'email', acts: false }, args: { query: 'from:mum' }, autonomy: all('ask') }), { decision: 'do', reason: 'read' });
});

test('acting follows the setting', () => {
  const meta = { category: 'calendar' as const, acts: true };
  assert.equal(decide({ meta, args: { title: 'Gym' }, autonomy: all('do') }).decision, 'do');
  assert.equal(decide({ meta, args: { title: 'Gym' }, autonomy: all('ask') }).decision, 'ask');
});

test('quiet hours make acting ask', () => {
  assert.equal(decide({ meta: { category: 'reminders', acts: true }, args: { text: 'water' }, autonomy: all('do'), quiet: true }).decision, 'ask');
});

test('currency amounts are money', () => {
  assert.equal(looksSensitive({ text: 'it costs $40' }), true);
  assert.equal(looksSensitive({ text: 'abeg send ₦2000' }), true);
});

test('normal chat is not flagged', () => {
  assert.equal(looksSensitive({ text: 'See you at 6, bring the football' }), false);
  assert.equal(looksSensitive({ title: 'Lunch with Ada' }), false);
});

test('nested args are checked', () => {
  assert.equal(looksSensitive({ a: [{ b: { c: 'reset my password' } }] }), true);
});
