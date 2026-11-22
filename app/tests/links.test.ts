/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appOf } from '../src/lib/links.ts';

test('names the app a link comes from', () => {
  assert.equal(appOf('https://youtu.be/abc'), 'YouTube');
  assert.equal(appOf('https://m.youtube.com/watch?v=1'), 'YouTube');
  assert.equal(appOf('https://www.tiktok.com/@a/video/1'), 'TikTok');
  assert.equal(appOf('https://www.instagram.com/p/x'), 'Instagram');
  assert.equal(appOf('https://x.com/a/status/1'), 'X');
  assert.equal(appOf('https://fb.watch/x'), 'Facebook');
  assert.equal(appOf('https://example.com/a'), 'example.com');
  assert.equal(appOf('not a link'), 'Web');
});
