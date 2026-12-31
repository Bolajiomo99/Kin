import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examLetter, examNeeds, isProductCode, mailToSay, senderName } from '../src/lib/officePure.ts';
import { routeWish } from '../src/lib/sightPure.ts';

const at = (said: string) => (routeWish(said) as { pathname?: string } | null)?.pathname ?? null;

test('new wishes open the right page', () => {
  assert.equal(at('write a letter to my landlord'), '/sight/office');
  assert.equal(at('open my office'), '/sight/office');
  assert.equal(at('scan this'), '/sight/things');
  assert.equal(at('open my things'), '/sight/things');
  assert.equal(at('help me in my exam, I need a reader'), '/sight/learn');
  assert.equal(at('I need extra time in my exam'), '/sight/learn');
  assert.equal(at('check my job replies'), '/sight/jobs/tracker');
  assert.equal(at('delete everything'), '/settings/privacy');
});

test('and the old ones still do', () => {
  assert.equal(at('read this letter for me'), '/sight/look');
  assert.equal(at('read this label'), '/sight/look');
  assert.equal(at('quiz me for my exam'), '/sight/learn');
  assert.equal(at('find me a job please'), '/sight/jobs');
  assert.equal(at('read my email'), null);
  assert.equal(at('S O S'), '/sight/sos');
});

test('email is easy to hear', () => {
  assert.equal(senderName('"Ada Obi" <ada@x.com>'), 'Ada Obi');
  assert.equal(senderName('ada.obi@x.com'), 'ada obi');
  assert.equal(mailToSay('Hello,\n\nSee https://a.b/c?d=1 now.\n\nOn Tue, 30 Dec 2026, Ben <b@x.com> wrote:\n> old words'), 'Hello,\nSee a link now.');
  assert.match(mailToSay('word '.repeat(2000)), /first part of a long email\.$/);
});

test('only a whole product code is looked up', () => {
  assert.ok(isProductCode('3017620422003'));
  assert.ok(isProductCode('036000291452'));
  assert.ok(!isProductCode('3017620422004'), 'wrong check digit');
  assert.ok(!isProductCode('https://example.com'));
});

test('the exam letter asks only for what was chosen', () => {
  assert.deepEqual(examNeeds('extra time and a reader please'), ['time', 'reader']);
  const l = examLetter(['time', 'reader', 'braille'], 'WAEC', 'Ada', '1 January 2027');
  assert.match(l, /My name is Ada\./);
  assert.match(l, /taking WAEC\./);
  assert.match(l, /extra time to finish each paper, a reader to read the questions to me and question papers in braille\./);
  assert.ok(!/scribe|large print/.test(l));
});
