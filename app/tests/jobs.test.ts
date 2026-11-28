import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerToPatch, classifyReply, firstNumber } from '../src/lib/jobsPure.ts';

const money = (s: string) => (/150/.test(s) ? 150000 : 0);

test('spoken answers become a profile', () => {
  assert.deepEqual(answerToPatch('roles', 'customer care, teaching and data entry', money), { roles: ['customer care', 'teaching', 'data entry'] });
  assert.deepEqual(answerToPatch('experienceYears', 'about three years', money), { experienceYears: 3 });
  assert.deepEqual(answerToPatch('location', 'anywhere from home', money), { location: '', remoteOk: true });
  assert.deepEqual(answerToPatch('location', 'in Ibadan', money), { location: 'Ibadan' });
  assert.deepEqual(answerToPatch('minPay', '150 thousand', money), { minPay: 150000 });
  assert.deepEqual(answerToPatch('about', 'skip', money), {});
  assert.equal(firstNumber('12 years'), 12);
});

test('employer replies are read', () => {
  assert.equal(classifyReply('We would like to invite you for an interview on Monday'), 'interview');
  assert.equal(classifyReply('Unfortunately we will not be moving forward'), 'rejected');
  assert.equal(classifyReply('Please send your NYSC certificate'), 'more_info');
});
