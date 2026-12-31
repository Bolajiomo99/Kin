/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { appLink, nightHour, shortcutPage, smsLink, storeFor, widgetDay } from '../src/lib/iphonePure.ts';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('every Siri shortcut opens a page that exists', () => {
  const names = [...read('../plugins/ios/KinShortcuts.swift').matchAll(/KinPage\.open\("(\w+)"\)/g)].map((m) => m[1]);
  assert.equal(names.length, 5);
  for (const n of names) {
    const page = shortcutPage(n);
    assert.ok(page, n);
    assert.ok(existsSync(new URL(`../app${page.pathname}.tsx`, import.meta.url)), page.pathname);
  }
  assert.equal(shortcutPage(''), null);
});

test('the shortcut and the app agree on where the page is left', () => {
  const module = read('../modules/kin-ios/ios/KinIosModule.swift');
  const intents = read('../plugins/ios/KinShortcuts.swift');
  for (const key of ['kin.pendingShortcut', 'KinShortcutPosted']) assert.ok(module.includes(`"${key}"`) && intents.includes(`"${key}"`), key);
});

test('app names find their link', () => {
  assert.equal(appLink('WhatsApp'), 'whatsapp://');
  assert.equal(appLink('Spotify app'), 'spotify://');
  assert.equal(appLink('Some bank'), null);
});

test('texts are written the way each phone wants', () => {
  assert.equal(smsLink('+2348012345678', 'Hi & bye', true), 'sms:+2348012345678&body=Hi%20%26%20bye');
  assert.equal(smsLink(null, 'Hi', false), 'sms:?body=Hi');
});

test('the widget has a line for now and each part of the days ahead, in order', () => {
  const day = widgetDay(new Date(2027, 0, 31, 13, 5));
  assert.deepEqual(day.slice(0, 4).map((d) => d.hour), [13, 18, 22, 6]);
  assert.ok(day.every((d, i) => i === 0 || d.at > day[i - 1].at));
  assert.ok(nightHour(23) && nightHour(3) && !nightHour(6));
});

test('each build sells credits through the right shop', () => {
  assert.equal(storeFor('ios', 'full'), 'apple');
  assert.equal(storeFor('android', 'play'), 'play');
  assert.equal(storeFor('android', 'full'), 'paystack');
});
