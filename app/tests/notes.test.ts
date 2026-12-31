/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buzzWords, expiryIn, NOTE_BUZZ, noteFromPrint, NOTES, oneNoteIn } from '../src/lib/notesPure.ts';

test('a note is named only when its print agrees', () => {
  assert.deepEqual(noteFromPrint('CENTRAL BANK OF NIGERIA\nONE THOUSAND NAIRA\n1000 A/12 345678'), { value: 1000, sure: true });
  assert.deepEqual(noteFromPrint('CENTRAL BANK OF NIGERIA FIVE HUNDRED NAIRA 500 Dr. Nnamdi Azikiwe'), { value: 500, sure: true });
  assert.deepEqual(noteFromPrint('NIGERIA 200 200 ALHAJI SIR AHMADU BELLO'), { value: 200, sure: true });
  assert.deepEqual(noteFromPrint('CENTRAL BANK OF NIGERIA FIVE NAIRA 5 5'), { value: 5, sure: true });
  assert.equal(noteFromPrint('').sure, false);
  assert.equal(noteFromPrint('FIVE HUNDRED NAIRA ONE THOUSAND NAIRA').sure, false, 'two notes in the picture');
  assert.equal(noteFromPrint('CENTRAL BANK OF NIGERIA 100').sure, false, 'one weak clue is not enough');
  assert.equal(noteFromPrint('Total 500 paid').sure, false);
});

test('each note feels different', () => {
  assert.equal(new Set(NOTES.map((n) => JSON.stringify(NOTE_BUZZ[n]))).size, NOTES.length);
  assert.equal(buzzWords(1000), '4 long buzzes');
  assert.equal(buzzWords(5), '1 short buzz');
});

test('the note in a spoken answer', () => {
  assert.equal(oneNoteIn('This is a 500 naira note. It looks fine.'), 500);
  assert.equal(oneNoteIn('That is one thousand naira.'), 1000);
  assert.equal(oneNoteIn('You have a 500 naira note and a 200 naira note. Total 700 naira.'), null);
  assert.equal(oneNoteIn('You have two 500 naira notes.'), null);
});

test('expiry dates on a pack', () => {
  const now = new Date(2026, 11, 31);
  assert.equal(expiryIn('MFG 01/2024\nEXP 03/2027', now)?.expired, false);
  assert.match(expiryIn('Expiry date: AUG 2025', now)!.say, /expired in August 2025/);
  assert.equal(expiryIn('EXP: 12/2026', now)?.expired, false, 'good until the month ends');
  assert.equal(expiryIn('Batch 1234', now), null);
});
