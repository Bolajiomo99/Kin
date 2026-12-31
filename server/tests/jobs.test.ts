import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyRoute, classifyReply, emptyProfile, monthlyPay, newApplication, scamCheck, scoreJob, step, type Job } from '../src/jobs/pure.ts';
import { remotive } from '../src/jobs/routes.ts';

const job = (p: Partial<Job> = {}): Job => ({ id: 'j1', title: 'Customer Care Officer', company: 'A Bank', location: 'Ikeja, Lagos', salary: '₦180,000 per month', snippet: 'Answer customer calls and emails. Excel skills. Inclusive employer.', link: 'https://example.com/j1', source: 'x', updated: new Date().toISOString(), type: 'Full-time', ...p });
const ada = { ...emptyProfile(), name: 'Ada', roles: ['customer care'], skills: ['Excel', 'phone calls'], location: 'Lagos', minPay: 150000 };

test('pay is read as naira per month', () => {
  assert.equal(monthlyPay('₦180,000 per month'), 180000);
  assert.equal(monthlyPay('NGN 2.4M per annum'), 200000);
  assert.equal(monthlyPay('150k'), 150000);
  assert.equal(monthlyPay('Competitive'), null);
});

test('jobs that fit score higher, with reasons', () => {
  const good = scoreJob(job(), ada);
  const bad = scoreJob(job({ title: 'Senior Welder', snippet: 'Heavy welding in Port Harcourt', location: 'Port Harcourt', salary: '₦90,000 per month' }), ada);
  assert.ok(good.score >= 70, String(good.score));
  assert.ok(bad.score < 35, String(bad.score));
  assert.ok(good.why.includes('in Lagos'));
});

test('scam jobs are spotted', () => {
  assert.equal(scamCheck(job({ snippet: 'Pay a processing fee of ₦15,000 to start' })).scam, true);
  assert.equal(scamCheck(job({ snippet: 'Apply via WhatsApp only 0803...' })).scam, true);
  assert.equal(scamCheck(job({ company: 'Big Bank PLC', snippet: 'send CV to bankjobs@gmail.com' })).scam, true);
  assert.equal(scamCheck(job()).scam, false);
});

test('an application can never be sent without a fresh yes', () => {
  const t0 = new Date('2026-11-28T10:00:00Z');
  let a = newApplication(job(), t0);
  assert.equal(step(a, { type: 'sent', via: 'email', to: 'x@y.ng' }, t0).ok, false);
  let r = step(a, { type: 'draft', cv: 'CV', letter: 'Letter' }, t0);
  assert.ok(r.ok);
  a = r.app;
  assert.deepEqual(step(a, { type: 'sent', via: 'email', to: 'x@y.ng' }, t0), { ok: false, reason: 'needs_yes' });
  assert.deepEqual(step(a, { type: 'confirm', method: 'tap' }, t0), { ok: false, reason: 'needs_proof' });
  r = step(a, { type: 'confirm', method: 'fingerprint' }, t0);
  assert.ok(r.ok);
  a = r.app;
  // Changing the letter after the yes takes the yes away.
  const changed = step(a, { type: 'draft', cv: 'CV', letter: 'New letter' }, t0);
  assert.ok(changed.ok && changed.app.confirmedAt === null);
  // A yes from 20 minutes ago is too old.
  assert.deepEqual(step(a, { type: 'sent', via: 'email', to: 'x@y.ng' }, new Date(t0.getTime() + 20 * 60000)), { ok: false, reason: 'yes_expired' });
  r = step(a, { type: 'sent', via: 'email', to: 'x@y.ng' }, new Date(t0.getTime() + 60000));
  assert.ok(r.ok && r.app.state === 'sent');
  a = r.app;
  r = step(a, { type: 'reply', kind: 'interview', summary: 'Tuesday 10 AM' }, t0);
  assert.ok(r.ok && r.app.state === 'interview');
  assert.equal(step(r.app, { type: 'skip' }, t0).ok, false);
});

test('employer replies are understood', () => {
  assert.equal(classifyReply('We are pleased to invite you for an interview on Tuesday'), 'interview');
  assert.equal(classifyReply('Unfortunately you were not successful this time'), 'rejected');
  assert.equal(classifyReply('We are pleased to offer you the role. Find the offer letter attached'), 'offer');
  assert.equal(classifyReply('Please send a copy of your ID card'), 'more_info');
});

test('applications go by email when the job gives one, else by its page', () => {
  assert.deepEqual(applyRoute(job({ snippet: 'Send your CV to careers@bank.ng' })), { via: 'email', to: 'careers@bank.ng' });
  assert.deepEqual(applyRoute(job()), { via: 'form', to: 'https://example.com/j1' });
});

test('work-from-home jobs need no key, only the ones Nigerians can take, and are asked for rarely', async () => {
  let asked = 0;
  let clock = 0;
  let down = false;
  const job = (id: number, place: string, url = `https://remotive.com/remote-jobs/${id}`) => ({ id, url, title: 'Customer Support Agent', company_name: 'Acme', candidate_required_location: place, salary: '$20,000', description: '<p>Help people by <b>email</b></p>', job_type: 'full_time', publication_date: '2026-12-29T10:00:00' });
  const get = remotive(
    (async () => {
      asked++;
      if (down) return new Response('no', { status: 503 });
      return new Response(JSON.stringify({ jobs: [job(1, 'Worldwide'), job(2, 'USA Only'), job(3, 'Africa, Europe'), job(4, '', 'https://elsewhere.example/4')] }));
    }) as typeof fetch,
    () => clock,
  );
  const [a, b] = await Promise.all([get(), get()]);
  assert.equal(asked, 1, 'two people at once share one question');
  assert.deepEqual(a.map((x) => x.id), ['rm:1', 'rm:3']);
  assert.equal(b, a);
  assert.equal(a[0].snippet, 'Help people by email');
  assert.equal(a[0].source, 'Remotive');
  clock = 5 * 3_600_000;
  await get();
  assert.equal(asked, 1);
  clock = 7 * 3_600_000;
  down = true;
  assert.deepEqual((await get()).map((x) => x.id), ['rm:1', 'rm:3'], 'an outage keeps the last list');
  await get();
  assert.equal(asked, 2, 'and is not hammered');
});
