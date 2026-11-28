import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, newGame, nextDir, play, starsFor, swipeDir, toneWav, windowMs } from '../src/lib/echoTrailPure.ts';
import { ASKS, isRight, norm, pickRound } from '../src/lib/kinAsksPure.ts';

test('echo trail: hits score, misses cost lives, every 5 hits levels up', () => {
  let g = newGame();
  for (let i = 0; i < 5; i++) {
    g = play(g, 'left', 1000);
    const r = answer(g, 'left', 1500);
    assert.equal(r.result, 'hit');
    g = r.game;
  }
  assert.equal(g.level, 2);
  assert.ok(g.score >= 50);
  g = play(g, 'right', 0);
  assert.equal(answer(g, 'left', 100).result, 'miss');
  g = play(answer(g, 'left', 100).game, 'ahead', 0);
  assert.equal(answer(g, 'ahead', windowMs(g.level) + 1).result, 'late');
  assert.ok(windowMs(30) >= 1100);
  assert.equal(starsFor(1000), 10);
});

test('echo trail: never the same side three times; swipes read right', () => {
  for (let i = 0; i < 50; i++) assert.notEqual(nextDir(['left', 'left']), 'left');
  assert.equal(swipeDir(-80, 5), 'left');
  assert.equal(swipeDir(90, -10), 'right');
  assert.equal(swipeDir(3, -70), 'ahead');
  assert.equal(swipeDir(5, 5), null);
});

test('echo trail: the tone is a real stereo wav, louder on its side', () => {
  const w = toneWav('left', 440, 100);
  assert.equal(String.fromCharCode(...w.slice(0, 4)), 'RIFF');
  const v = new DataView(w.buffer);
  let l = 0;
  let r = 0;
  for (let o = 44; o < w.length; o += 4) {
    l += Math.abs(v.getInt16(o, true));
    r += Math.abs(v.getInt16(o + 2, true));
  }
  assert.ok(l > r * 5);
});

test('kin asks: kind matching', () => {
  const piano = ASKS.find((a) => a.id === 'r1')!;
  assert.ok(isRight('a piano', piano));
  assert.ok(isRight('I think it is a pianno', piano));
  assert.ok(!isRight('a door', piano));
  assert.ok(isRight('Abuja', ASKS.find((a) => a.id === 'q1')!));
  assert.ok(isRight('thirty six', ASKS.find((a) => a.id === 'q4')!));
  assert.ok(isRight('ẹwà ló bù sí', ASKS.find((a) => a.id === 'p6')!));
  assert.equal(norm('The Échó!'), 'echo');
  const round = pickRound('riddle', ['r1', 'r2'], 5);
  assert.equal(round.length, 5);
  assert.ok(round.every((x) => x.kind === 'riddle' && x.id !== 'r1'));
});
