/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEmail, fromBase64Url, plainBody, toBase64Url } from '../src/services/mime.ts';

test('base64url round trip with accents and emoji', () => {
  for (const s of ['', 'a', 'ab', 'abc', 'Bonjour, ça va ? 🦊', 'Ẹ káàárọ̀']) assert.equal(fromBase64Url(toBase64Url(s)), s);
  assert.equal(toBase64Url('hi?>'), Buffer.from('hi?>').toString('base64url'));
});

test('email has headers and body', () => {
  const raw = fromBase64Url(buildEmail({ to: 'ada@x.com', subject: 'Hello', body: 'See you soon' }));
  assert.match(raw, /^To: ada@x.com\r\n/);
  assert.match(raw, /Subject: Hello\r\n/);
  assert.match(raw, /\r\n\r\nSee you soon$/);
});

test('header injection is refused', () => {
  assert.throws(() => buildEmail({ to: 'a@x.com\r\nBcc: evil@x.com', subject: 's', body: 'b' }));
});

test('unicode subjects are encoded', () => {
  assert.match(fromBase64Url(buildEmail({ to: 'a@x.com', subject: 'Ça va 🦊', body: '' })), /Subject: =\?UTF-8\?B\?/);
});

test('plain body prefers text, falls back to html', () => {
  const enc = (s: string) => Buffer.from(s).toString('base64url');
  assert.equal(plainBody({ parts: [{ mimeType: 'text/html', body: { data: enc('<b>x</b>') } }, { mimeType: 'text/plain', body: { data: enc('plain') } }] }), 'plain');
  assert.equal(plainBody({ mimeType: 'text/html', body: { data: enc('<p>Hi&nbsp;there</p>') } }), 'Hi there');
});
