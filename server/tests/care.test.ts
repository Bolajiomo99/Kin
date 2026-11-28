import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categorize, findBills, goalPlan, needsSecondYes, parseAlert, strangeCharges, weekSummary, weekSpeech, type Txn } from '../src/care/pure.ts';

const now = new Date('2026-11-28T12:00:00Z');

test('bank alerts are read into money in and money out', () => {
  const a = parseAlert('Acct:0123**89 Amt:NGN4,500.00 DR Desc:MTN AIRTIME Avail Bal:NGN79,750.00', now)!;
  assert.equal(a.type, 'debit');
  assert.equal(a.amount, 4500);
  assert.equal(a.balance, 79750);
  assert.match(a.narration, /MTN AIRTIME/);
  const b = parseAlert('You have received NGN120,000.00 from ADA OKAFOR. Bal: NGN199,750.00', now)!;
  assert.equal(b.type, 'credit');
  assert.equal(b.amount, 120000);
  assert.equal(b.balance, 199750);
  const c = parseAlert('Debit Alert! ₦25,000 to QUICKPAY 0098', now)!;
  assert.equal(c.type, 'debit');
  assert.equal(c.amount, 25000);
  assert.equal(parseAlert('Your OTP is 123456', now), null);
  assert.equal(parseAlert('Happy Sunday from your bank', now), null);
});

test('spending is grouped into plain categories', () => {
  assert.equal(categorize('MTN AIRTIME'), 'airtime');
  assert.equal(categorize('SMS ALERT CHARGES'), 'charges');
  assert.equal(categorize('DSTV SUBSCRIPTION'), 'bills');
  assert.equal(categorize('BOLT RIDE'), 'transport');
  assert.equal(categorize('chicken republic ikeja'), 'food');
});

const tx = (id: string, daysAgo: number, type: Txn['type'], amount: number, narration: string, hour = 12): Txn => {
  const d = new Date(now.getTime() - daysAgo * 86400000);
  d.setUTCHours(hour - 1, 0, 0, 0);
  return { id, at: d.toISOString(), type, amount, narration, balance: null, source: 'bank', currency: 'NGN' };
};

test('a week in plain words, compared with the week before', () => {
  const list = [tx('1', 1, 'credit', 120000, 'SALARY'), tx('2', 2, 'debit', 30000, 'SHOPRITE FOOD'), tx('3', 3, 'debit', 1150, 'SMS ALERT CHARGE'), tx('4', 9, 'debit', 60000, 'RENT')];
  const w = weekSummary(list, now);
  assert.equal(w.came, 120000);
  assert.equal(w.went, 31150);
  assert.equal(w.charges, 1150);
  assert.equal(w.biggest, 'food');
  assert.equal(w.lastWeekWent, 60000);
  assert.match(weekSpeech(w), /less than last week/);
});

test('strange charges: at night, twice in a row, big to someone new', () => {
  const history = [tx('h1', 20, 'debit', 3000, 'MTN AIRTIME'), tx('h2', 18, 'debit', 5000, 'BOLT'), tx('h3', 15, 'debit', 4000, 'SHOPRITE')];
  const night = strangeCharges([tx('n', 0, 'debit', 25000, 'QUICKPAY 0098', 2)], history);
  assert.equal(night[0].why, 'night');
  const big = strangeCharges([tx('b', 0, 'debit', 45000, 'CHIDI MOTORS')], history);
  assert.equal(big[0].why, 'big_new');
  const a = tx('t1', 0, 'debit', 2000, 'BOLT', 14);
  const b = { ...a, id: 't2', at: new Date(Date.parse(a.at) + 3 * 60000).toISOString() };
  assert.ok(strangeCharges([a, b], history).some((f) => f.why === 'twice'));
  assert.deepEqual(strangeCharges([tx('ok', 0, 'debit', 3500, 'MTN AIRTIME')], history), []);
});

test('bills that come back every month', () => {
  const list = [tx('d1', 62, 'debit', 12500, 'DSTV'), tx('d2', 31, 'debit', 12500, 'DSTV'), tx('d3', 1, 'debit', 12500, 'DSTV'), tx('x', 5, 'debit', 900, 'BOLT')];
  const bills = findBills(list, now);
  assert.equal(bills.length, 1);
  assert.equal(bills[0].amount, 12500);
  assert.ok(Date.parse(bills[0].next) > now.getTime());
});

test('savings goals say how much a week', () => {
  const p = goalPlan({ id: 'g', name: 'School fees', target: 20000, saved: 9000, by: '2027-03-15T00:00:00Z', createdAt: '2026-11-01T00:00:00Z' }, now);
  assert.equal(p.pct, 45);
  assert.equal(p.left, 11000);
  assert.ok(p.weekly! >= 700 && p.weekly! <= 1000);
  assert.equal(goalPlan({ id: 'g', name: 'x', target: 100, saved: 100, by: null, createdAt: now.toISOString() }, now).done, true);
});

test('the safety lock asks a trusted person only for big sends', () => {
  const lock = { on: true, above: 30000, trusted: { name: 'Tunde', phone: '+2348030000000' } };
  assert.equal(needsSecondYes(lock, 45000), true);
  assert.equal(needsSecondYes(lock, 30000), false);
  assert.equal(needsSecondYes({ ...lock, on: false }, 45000), false);
  assert.equal(needsSecondYes({ ...lock, trusted: null }, 45000), false);
});
