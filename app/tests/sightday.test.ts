/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doseToMark, dosesToday, formSpeech, parseForm, parseQuiz, pillSpeech, quizRight, salesSpeech, sayTime, sellFrom, spokenPill, spokenReminder, spokenSale, spokenStock, spokenTimes, sums } from '../src/lib/sightDayPure.ts';
import { bearing, heardProblem, isSos, placeIn, quickWish, routeWish, saysNo, saysYes, spokenAmount, turnWords, whyNot } from '../src/lib/sightPure.ts';

const at = (r: ReturnType<typeof routeWish>) => (r && 'pathname' in r ? r.pathname : r);

test('only real trouble opens SOS', () => {
  for (const s of ['help me', 'Help!', 'please help me now', 'SOS', 'I fell', 'egbami o']) assert.ok(isSos(s), s);
  for (const s of ['help me read this letter', 'can you help me send an email', 'help me find a job']) assert.ok(!isSos(s), s);
  assert.equal(at(routeWish('help me read this letter')), '/sight/look');
});

test('words are matched whole', () => {
  assert.equal(routeWish('how do you bake bread'), null);
  assert.equal(routeWish('who designed the flag'), null);
  assert.equal(routeWish('what happens on Sunday'), null);
  assert.equal(routeWish('read my email'), null, 'email goes to the full Kin');
  assert.equal(at(routeWish('is this a scam')), '/sight/scam');
  assert.equal(at(routeWish('did I take my medicine')), '/sight/pills');
  assert.equal(at(routeWish('I sold two bags of rice for 5000')), '/sight/business');
  assert.equal(at(routeWish('fill this form')), '/sight/form');
  assert.equal(at(routeWish('where am I')), '/sight/places');
  assert.equal(at(routeWish('is the light on')), '/sight/light');
});

test('the place is taken out of the sentence', () => {
  assert.equal(placeIn('please take me to the nearest pharmacy'), 'the nearest pharmacy');
  assert.equal(placeIn('how do I get to Balogun market please?'), 'Balogun market');
  assert.equal(placeIn('take me home'), 'home');
  assert.deepEqual(routeWish('Kin, take me to Yaba bus stop'), { pathname: '/sight/walk', params: { to: 'Yaba bus stop' } });
});

test('quick wishes work from any screen', () => {
  assert.equal(quickWish('go back'), 'back');
  assert.equal(quickWish('say that again'), 'again');
  assert.equal(quickWish('What time is it?'), 'time');
  assert.equal(quickWish('what can I say?'), 'help');
  assert.deepEqual(quickWish('call Mama'), { call: 'mama' });
  assert.equal(quickWish('call for help'), null);
  assert.deepEqual(quickWish('remind me to buy bread at 5 pm'), { remind: 'buy bread at 5 pm' });
  assert.ok(saysYes('yes please') && !saysYes("no, don't") && saysNo('stop'));
});

test('failures are explained, not blamed on the internet', () => {
  assert.match(whyNot({ status: 401, message: 'unauthorized' }), /sign in/);
  assert.match(whyNot({ code: 'no_key' }), /credits/);
  assert.match(whyNot({ status: 503, message: 'maps_not_ready' }), /not switched on yet/);
  assert.match(whyNot({ status: 0, message: 'offline' }), /internet/);
  assert.match(heardProblem('not-allowed'), /microphone is not allowed/);
});

test('times said out loud', () => {
  assert.deepEqual(spokenTimes('at 8 in the morning and 9 at night'), ['08:00', '21:00']);
  assert.deepEqual(spokenTimes('8am, 2 pm and 14:30'), ['08:00', '14:00', '14:30']);
  assert.deepEqual(spokenTimes('eight o clock in the morning'), ['08:00']);
  assert.deepEqual(spokenTimes('half past seven in the evening'), ['19:30']);
  assert.deepEqual(spokenTimes('at noon'), ['12:00']);
  assert.deepEqual(spokenTimes('twice a day'), ['08:00', '20:00']);
  assert.deepEqual(spokenTimes('take 2 tablets at 9 pm'), ['21:00']);
  assert.equal(sayTime('08:00'), '8 in the morning');
  assert.equal(sayTime('21:05'), '9 05 at night');
});

test('reminders said out loud', () => {
  const now = new Date(2026, 11, 31, 15, 0);
  assert.deepEqual(spokenReminder('buy bread in 20 minutes', now), { title: 'buy bread', due: now.getTime() + 20 * 60_000 });
  assert.deepEqual(spokenReminder('call Ada tomorrow at 9 am', now), { title: 'call Ada', due: new Date(2027, 0, 1, 9, 0).getTime() });
  assert.deepEqual(spokenReminder('cook at 7', now), { title: 'cook', due: new Date(2026, 11, 31, 19, 0).getTime() });
  assert.equal(spokenReminder('buy salt', now).due, null);
});

test('medicine: what was taken is only what was marked', () => {
  assert.deepEqual(spokenPill('Remind me to take my Paracetamol at 8 in the morning and 8 at night'), { name: 'Paracetamol', times: ['08:00', '20:00'] });
  const pills = [{ id: 'p', name: 'Paracetamol', times: ['08:00', '20:00'], notifIds: [] }];
  const morning = dosesToday(pills, [], '2026-12-31', 8 * 60 + 10);
  assert.equal(morning[0].state, 'due');
  assert.equal(doseToMark(morning, 490)?.time, '08:00');
  const late = dosesToday(pills, [], '2026-12-31', 11 * 60);
  assert.match(pillSpeech(late, String), /do not take a double dose/);
  const taken = dosesToday(pills, [{ pill: 'p', day: '2026-12-31', time: '08:00', at: 5 }], '2026-12-31', 11 * 60);
  assert.match(pillSpeech(taken, () => '8:05'), /You took Paracetamol at 8:05.*Next is Paracetamol at 8 at night/);
  assert.equal(doseToMark(taken, 11 * 60), null, 'a dose nine hours away is not marked early');
});

test('sales by voice', () => {
  assert.deepEqual(spokenSale('I sold two bags of rice for 5,000', spokenAmount), { item: 'bags of rice', qty: 2, total: 5000 });
  assert.deepEqual(spokenSale('sold 3 sachets of milk at 200 each', spokenAmount), { item: 'sachets of milk', qty: 3, total: 600 });
  assert.equal(spokenSale('sold some rice', spokenAmount), null);
  assert.deepEqual(spokenStock('I have 20 bags of rice'), { item: 'bags of rice', qty: 20, add: false });
  assert.deepEqual(spokenStock('add 5 bags of rice to my stock'), { item: 'bags of rice', qty: 5, add: true });
  assert.deepEqual(sellFrom({ rice: 3 }, 'rice', 2), { stock: { rice: 1 }, left: 1 });
  assert.match(salesSpeech([{ id: '1', at: 0, item: 'rice', qty: 1, total: 5000 }, { id: '2', at: 0, item: 'milk', qty: 1, total: 600 }]), /5,600 naira today from 2 sales\. Most came from rice/);
});

test('forms and quizzes from Kin’s answer', () => {
  const f = parseForm('Sure: {"title":"Bank form","about":"Opens an account","fields":[{"label":"Full name","ask":"What is your full name?"},{"label":"Date","value":"1 Jan"}]}')!;
  assert.equal(f.fields.length, 2);
  assert.match(formSpeech(f), /Full name: left blank\. Date: 1 Jan/);
  assert.equal(parseForm('that is a cat'), null);
  assert.equal(parseQuiz('[{"q":"Capital of Nigeria?","a":"Abuja"}]')[0].a, 'Abuja');
  assert.ok(quizRight('I think it is Abuja', 'Abuja') && quizRight('twelve', '12') && !quizRight('Lagos', 'Abuja'));
  assert.equal(sums(5).length, 5);
});

test('left, right and behind from a compass', () => {
  assert.ok(Math.abs(bearing({ lat: 6.5, lon: 3.3 }, { lat: 6.6, lon: 3.3 })) < 1);
  assert.equal(turnWords(0, 90).side, 'right');
  assert.equal(turnWords(10, 350).side, 'ahead');
  assert.equal(turnWords(90, 0).side, 'left');
  assert.equal(turnWords(0, 180).side, 'behind');
});
