/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firstLink, helperAsk, PANEL, parseReminder, tidy } from '../src/lib/helperPure.ts';

test('the panel has the laptop buttons and the Butler-style helpers', () => {
  const ids = PANEL.map((p) => p.id);
  for (const id of ['act', 'draft', 'save', 'copy', 'analyze', 'solve', 'translate', 'laptop_send', 'laptop_tell']) assert.ok(ids.includes(id as never), id);
});

test('screen text is fenced as data and the answer language is set', () => {
  const q = helperAsk('translate', 'Bonjour', { lang: 'yo' });
  assert.match(q, /"""\nBonjour\n"""/);
  assert.match(q, /code "yo"/);
});

test('reminders are read safely', () => {
  const r = parseReminder('Sure: {"title":"Pay NEPA bill","due":"2026-11-25T09:00:00Z","say":"I will remind you tomorrow at 10."}');
  assert.equal(r?.title, 'Pay NEPA bill');
  assert.equal(r?.due, Date.parse('2026-11-25T09:00:00Z'));
  assert.equal(parseReminder('no json here'), null);
  assert.equal(parseReminder('{"title":"x","due":"whenever"}')?.due, null);
});

test('tidy text and find links', () => {
  assert.equal(tidy('  Hi \n\nHi\nThere '), 'Hi\nThere');
  assert.equal(firstLink('see https://kinmi.me/x now'), 'https://kinmi.me/x');
});
