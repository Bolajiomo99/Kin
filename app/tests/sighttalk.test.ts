import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash, nameIn } from '../src/lib/sightDayPure.ts';
import { lightGap, lightWords, routeWish, turnSide } from '../src/lib/sightPure.ts';
import { checkScam as phoneScam } from '../src/lib/scamPure.ts';
import { checkScam as serverScam } from '../../server/src/sight/scam.ts';

test('names are picked out of a sentence', () => {
  assert.equal(nameIn('My name is ada obi.'), 'Ada Obi');
  assert.equal(nameIn('Hello Kin, I am Bola'), 'Bola');
  assert.equal(nameIn('No, it is Tunde'), 'Tunde');
  assert.equal(nameIn('Ngozi'), 'Ngozi');
});

test('turns and light', () => {
  assert.equal(turnSide('turn-slight-left'), 'left');
  assert.equal(turnSide('sharp right'), 'right');
  assert.equal(turnSide(null), 'ahead');
  assert.match(lightWords(0), /dark/);
  assert.ok(lightGap(0) > lightGap(100) && lightGap(100) > lightGap(20_000) && lightGap(1e6) >= 120);
  assert.notEqual(hash('Hello'), hash('Hallo'));
});

test('every screen a wish can open exists', async () => {
  const { existsSync } = await import('node:fs');
  const said = ['read this', 'how much money is this', 'my medicine', 'I sold two loaves for 500', 'quiz me', 'fill a form', 'save this place', 'where am I', 'is the light on', 'talk to a volunteer', 'is everything working', 'take me to the market', 'is this a scam', 'weather', 'my people', 'settings', 'find me a job', 'my balance', 'play a game', 'tell me a story', 'diary', 'send money', 'learn my voice', 'help me'];
  for (const s of said) {
    const r = routeWish(s);
    assert.ok(r && 'pathname' in r, s);
    assert.ok(existsSync(`app${r.pathname}.tsx`) || existsSync(`app${r.pathname}/index.tsx`), `${s} opens ${r.pathname}`);
  }
});

test('the phone checks scams with the same rules as the server', () => {
  for (const m of ['Your BVN is blocked. Click http://bit.ly/x and send your PIN now', 'Congratulations! You won N5,000,000. Pay N5,000 to claim', 'Credit Alert! Acct: 01**89 Amt: NGN5,000.00 Avail Bal: NGN12,300.00', 'See you at church tomorrow', 'I dey hospital, abeg send me 20k urgent, na my new number', 'Your parcel is held. Pay a delivery fee at www.nipost-ng.top', ''])
    assert.deepEqual(phoneScam(m), serverScam(m), m);
});
