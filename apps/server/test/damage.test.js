import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { startServer, client, memberEmail, staffEmail } from './helpers.js';
import { addDays, weekday } from '../src/rules.js';

let srv, api, staff;
const tokens = {};

test.before(async () => {
  srv = await startServer();
  api = client(srv.base);
  staff = await api.login(staffEmail('s01'));
  for (const id of ['m001', 'm002', 'm003', 'm004', 'm005', 'm006', 'm007', 'm008', 'm009']) {
    tokens[id] = await api.login(memberEmail(id));
  }
});
test.after(() => srv.stop());

// A tiny valid PNG (1 x 1 pixel) as a data URL.
const PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

// Tuesdays in 2028, far from the sample data.
const tue = (n) => {
  const d = addDays('2028-03-07', 7 * n);
  assert.equal(weekday(d), 2);
  return d;
};
let week = 0;

// Reserves a Cordless Drill for three days and has staff collect it at the start of the loan.
async function collectedLoan(memberId) {
  const start = tue(week++);
  const end = addDays(start, 2);
  const r = await api.call('POST', '/api/reservations', { token: tokens[memberId], body: { toolId: 't01', start, end } });
  assert.equal(r.status, 201);
  const c = await api.call('POST', `/api/reservations/${r.body.id}/collect`, { token: staff, now: `${start}T05:00:00Z` });
  assert.equal(c.status, 200);
  return { id: r.body.id, start, end, memberId };
}

function report(loan, body = { note: 'The cord is frayed.', photo: PHOTO }, now) {
  return api.call('POST', `/api/reservations/${loan.id}/damage-reports`, { token: tokens[loan.memberId], body, now });
}

function settle(id, chargePaise, now) {
  return api.call('POST', `/api/staff/damage-reports/${id}/settle`, { token: staff, body: { chargePaise }, now });
}

const balanceOf = async (memberId) => (await api.call('GET', '/api/me/balance', { token: tokens[memberId] })).body.balancePaise;

test('a member can report damage on a collected tool', async () => {
  const loan = await collectedLoan('m001');
  const r = await report(loan);
  assert.equal(r.status, 201);
  assert.equal(r.body.status, 'open');
  assert.equal(r.body.reservationId, loan.id);
  assert.equal(r.body.memberId, 'm001');
  assert.equal(r.body.photo, PHOTO);
  assert.equal(r.body.chargePaise, null);
});

test('a photo is optional, a note is not', async () => {
  const loan = await collectedLoan('m002');
  const noNote = await report(loan, { note: '   ' });
  assert.equal(noNote.status, 400);
  const ok = await report(loan, { note: 'Handle is loose.' });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.photo, null);
});

test('a photo must be a small image', async () => {
  const loan = await collectedLoan('m003');
  const wrongType = await report(loan, { note: 'Cracked.', photo: 'data:text/html;base64,PGI+aGk8L2I+' });
  assert.equal(wrongType.status, 400);
  const notData = await report(loan, { note: 'Cracked.', photo: 'https://example.com/a.png' });
  assert.equal(notData.status, 400);
  const big = 'data:image/png;base64,' + Buffer.alloc(200_000, 1).toString('base64');
  const tooBig = await report(loan, { note: 'Cracked.', photo: big });
  assert.equal(tooBig.status, 400);
  assert.match(tooBig.body.error, /too large/);
});

test('only a collected or returned reservation can be reported', async () => {
  const start = tue(week++);
  const r = await api.call('POST', '/api/reservations', { token: tokens.m004, body: { toolId: 't01', start, end: addDays(start, 1) } });
  const early = await report({ id: r.body.id, memberId: 'm004' });
  assert.equal(early.status, 409);
});

test('a member cannot report on someone else\'s reservation', async () => {
  const loan = await collectedLoan('m005');
  const r = await api.call('POST', `/api/reservations/${loan.id}/damage-reports`, {
    token: tokens.m006, body: { note: 'Not mine.' },
  });
  assert.equal(r.status, 404);
  const asStaff = await api.call('POST', `/api/reservations/${loan.id}/damage-reports`, { token: staff, body: { note: 'x' } });
  assert.equal(asStaff.status, 403);
});

test('a second report for the same reservation is refused', async () => {
  const loan = await collectedLoan('m006');
  assert.equal((await report(loan)).status, 201);
  assert.equal((await report(loan)).status, 409);
});

test('sending the same report twice at once files one', async () => {
  const loan = await collectedLoan('m007');
  const results = await Promise.all([report(loan), report(loan)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
});

test('a member reads their own report and staff read any', async () => {
  const loan = await collectedLoan('m008');
  const created = await report(loan);
  const own = await api.call('GET', `/api/damage-reports/${created.body.id}`, { token: tokens.m008 });
  assert.equal(own.status, 200);
  assert.equal(own.body.note, 'The cord is frayed.');
  const otherMember = await api.call(
  'GET',
  `/api/damage-reports/${created.body.id}`,
  { token: tokens.m007 }
  );

  assert.equal(
  otherMember.status,
  404,
  'A member must not read another member report'
  );
  const asStaff = await api.call('GET', `/api/damage-reports/${created.body.id}`, { token: staff });
  assert.equal(asStaff.status, 200);
  assert.equal((await api.call('GET', '/api/damage-reports/999999', { token: staff })).status, 404);
  assert.equal((await api.call('GET', '/api/damage-reports/abc', { token: tokens.m008 })).status, 404);
  assert.equal((await api.call('GET', `/api/damage-reports/${created.body.id}`)).status, 401);
});

test('lists: members see their own, staff see all and can filter', async () => {
  const mine = await api.call('GET', '/api/me/damage-reports', { token: tokens.m001 });
  assert.equal(mine.status, 200);
  assert.ok(mine.body.length >= 1);
  assert.ok(mine.body.every((r) => r.memberId === 'm001'));
  const all = await api.call('GET', '/api/staff/damage-reports?status=open', { token: staff });
  assert.equal(all.status, 200);
  assert.ok(new Set(all.body.map((r) => r.memberId)).size > 1);
  assert.ok(all.body.every((r) => r.status === 'open'));
  assert.equal((await api.call('GET', '/api/staff/damage-reports', { token: tokens.m001 })).status, 403);
  assert.equal((await api.call('GET', '/api/staff/damage-reports?status=nope', { token: staff })).status, 400);
});

test('settling adds the charge to the member\'s balance', async () => {
  const loan = await collectedLoan('m001');
  const before = await balanceOf('m001');
  const created = await report(loan, { note: 'Chuck is bent.' });
  const s = await settle(created.body.id, 12500);
  assert.equal(s.status, 200);
  assert.equal(s.body.status, 'settled');
  assert.equal(s.body.chargePaise, 12500);
  assert.equal(await balanceOf('m001'), before + 12500);
  const fees = (await api.call('GET', '/api/me/balance', { token: tokens.m001 })).body.fees;
  assert.ok(fees.some((f) => f.reservationId === loan.id && f.amountPaise === 12500 && f.kind === 'damage'));
});

test('a charge above the deposit is refused', async () => {
  const loan = await collectedLoan('m002');
  const created = await report(loan);
  const tooMuch = await settle(created.body.id, 40001);
  assert.equal(tooMuch.status, 400);
  const still = await api.call('GET', `/api/damage-reports/${created.body.id}`, { token: staff });
  assert.equal(still.body.status, 'open');
  const exact = await settle(created.body.id, 40000);
  assert.equal(exact.status, 200);
});

test('late fees and damage charges share the deposit cap', async () => {
  const loan = await collectedLoan('m009');
  const returned = await api.call('POST', `/api/reservations/${loan.id}/return`, {
    token: tokens.m009, now: `${addDays(loan.end, 1)}T00:00:00Z`,
  });
  assert.equal(returned.status, 200);
  assert.equal(returned.body.feePaise, 4000);
  const created = await report(loan);
  assert.equal((await settle(created.body.id, 36001)).status, 400);
  assert.equal((await settle(created.body.id, 36000)).status, 200);
  assert.equal((await api.call('GET', '/api/me/balance', { token: tokens.m009 })).body.fees
    .filter((fee) => fee.reservationId === loan.id && !fee.waived)
    .reduce((sum, fee) => sum + fee.amountPaise, 0), 40000);
});

test('late fees respect an existing damage charge and repeated returns add nothing', async () => {
  const loan = await collectedLoan('m009');
  const created = await report(loan);
  assert.equal((await settle(created.body.id, 36000)).status, 200);
  const returned = await api.call('POST', `/api/reservations/${loan.id}/return`, {
    token: tokens.m009, now: `${addDays(loan.end, 1)}T00:00:00Z`,
  });
  assert.equal(returned.status, 200);
  assert.equal(returned.body.feePaise, 4000);
  const repeated = await api.call('POST', `/api/reservations/${loan.id}/return`, {
    token: tokens.m009, now: `${addDays(loan.end, 2)}T00:00:00Z`,
  });
  assert.equal(repeated.status, 200);
  assert.equal(repeated.body.feePaise, 0);
});

test('waived fees do not consume the damage charge cap', async () => {
  const loan = await collectedLoan('m009');
  const returned = await api.call('POST', `/api/reservations/${loan.id}/return`, {
    token: tokens.m009, now: `${addDays(loan.end, 1)}T00:00:00Z`,
  });
  assert.equal(returned.body.feePaise, 4000);
  const fees = (await api.call('GET', '/api/me/balance', { token: tokens.m009 })).body.fees;
  const lateFeeRow = fees.find((fee) => fee.reservationId === loan.id && fee.kind === 'late');
  assert.equal((await api.call('POST', `/api/staff/fees/${lateFeeRow.id}/waive`, { token: staff })).status, 200);
  const created = await report(loan);
  assert.equal((await settle(created.body.id, 40000)).status, 200);
});

test('a charge must be a whole number of paise, zero or more', async () => {
  const loan = await collectedLoan('m003');
  const created = await report(loan);
  for (const bad of [-1, 10.5, '500', null, undefined]) {
    assert.equal((await settle(created.body.id, bad)).status, 400, `charge ${bad}`);
  }
  assert.equal((await settle(9999, 100)).status, 404);
});

test('settling with no charge closes the report and adds no fee', async () => {
  const loan = await collectedLoan('m004');
  const before = await balanceOf('m004');
  const created = await report(loan);
  assert.equal((await settle(created.body.id, 0)).status, 200);
  assert.equal(await balanceOf('m004'), before);
});

test('a report is settled once, and only by staff', async () => {
  const loan = await collectedLoan('m005');
  const created = await report(loan);
  const asMember = await api.call('POST', `/api/staff/damage-reports/${created.body.id}/settle`, {
    token: tokens.m005, body: { chargePaise: 100 },
  });
  assert.equal(asMember.status, 403);
  assert.equal((await settle(created.body.id, 100)).status, 200);
  assert.equal((await settle(created.body.id, 100)).status, 409);
  const other = await collectedLoan('m006');
  const second = await report(other);
  const results = await Promise.all([settle(second.body.id, 500), settle(second.body.id, 500)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
});

test('a waived damage charge is not owed', async () => {
  const loan = await collectedLoan('m007');
  const before = await balanceOf('m007');
  const created = await report(loan);
  await settle(created.body.id, 3000);
  assert.equal(await balanceOf('m007'), before + 3000);
  const fees = (await api.call('GET', '/api/me/balance', { token: tokens.m007 })).body.fees;
  const fee = fees.find((f) => f.reservationId === loan.id);
  assert.equal((await api.call('POST', `/api/staff/fees/${fee.id}/waive`, { token: staff })).status, 200);
  assert.equal(await balanceOf('m007'), before);
});

test('a report on a returned reservation is accepted', async () => {
  const loan = await collectedLoan('m008');
  const back = await api.call('POST', `/api/reservations/${loan.id}/return`, { token: tokens.m008, now: `${loan.start}T09:00:00Z` });
  assert.equal(back.status, 200);
  assert.equal((await report(loan)).status, 201);
});

test('the photo is removed 30 days after settlement', async () => {
  const loan = await collectedLoan('m001');
  const created = await report(loan);
  const settledAt = `${addDays(loan.end, 1)}T10:00:00Z`;
  assert.equal((await settle(created.body.id, 500, settledAt)).status, 200);
  const at = (days, extraMs = 0) => new Date(Date.parse(settledAt) + days * 86400000 + extraMs).toISOString();
  const read = (now) => api.call('GET', `/api/damage-reports/${created.body.id}`, { token: tokens.m001, now });

  const day29 = await read(at(29, 23 * 3600000));
  assert.equal(day29.body.photo, PHOTO);
  const day30 = await read(at(30));
  assert.equal(day30.body.photo, null);
  assert.equal(day30.body.photoRemovedAt, at(30));
  assert.equal(day30.body.note, 'The cord is frayed.');
  const later = await read(at(31));
  assert.equal(later.body.photo, null);
});

test('startup cleanup removes an old settled photo without a report read', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'toolshed-photo-cleanup-'));
  const dbFile = path.join(dir, 'test.db');
  const oldSettlement = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
  const first = await createApp({ dbFile, seed: true });
  try {
    const reservation = await first.db.get("SELECT id, member_id FROM reservations WHERE status = 'returned' LIMIT 1");
    await first.db.run(
      `INSERT INTO damage_reports
       (reservation_id, member_id, note, photo, status, charge_paise, settled_at, created_at)
       VALUES (?, ?, ?, ?, 'settled', ?, ?, ?)`,
      [reservation.id, reservation.member_id, 'Old photo', PHOTO, 100, oldSettlement, oldSettlement],
    );
  } finally {
    await first.db.close();
  }

  const second = await createApp({ dbFile, seed: false });
  try {
    const cleaned = await second.db.get('SELECT photo, photo_removed_at FROM damage_reports ORDER BY id DESC LIMIT 1');
    assert.equal(cleaned.photo, null);
    assert.ok(cleaned.photo_removed_at);
  } finally {
    await second.db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a report that is not settled keeps its photo', async () => {
  const loan = await collectedLoan('m002');
  const created = await report(loan);
  const far = `${addDays(loan.end, 200)}T10:00:00Z`;
  const read = await api.call('GET', `/api/damage-reports/${created.body.id}`, { token: staff, now: far });
  assert.equal(read.body.photo, PHOTO);
});

test('a member can dispute a settled report within 7 days', async () => {
  const loan = await collectedLoan('m003');
  const created = await report(loan);
  const settledAt = `${addDays(loan.end, 1)}T10:00:00Z`;
  await settle(created.body.id, 2500, settledAt);
  const balanceBefore = await balanceOf('m003');
  const res = await api.call('POST', `/api/damage-reports/${created.body.id}/dispute`, {
    token: tokens.m003, body: { reason: 'The drill was already damaged when I collected it.' },
    now: `${addDays(loan.end, 3)}T10:00:00Z`,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.disputed, true);
  assert.equal(res.body.disputeReason, 'The drill was already damaged when I collected it.');
  assert.equal(await balanceOf('m003'), balanceBefore);
  const staffReports = await api.call('GET', '/api/staff/damage-reports?status=settled', { token: staff });
  const staffReport = staffReports.body.find((r) => r.id === created.body.id);
  assert.equal(staffReport.disputed, true);
  assert.equal(staffReport.disputeReason, res.body.disputeReason);
});

test('a dispute is rejected after seven days', async () => {
  const loan = await collectedLoan('m004');
  const created = await report(loan);
  const settledAt = `${addDays(loan.end, 1)}T10:00:00Z`;
  await settle(created.body.id, 2500, settledAt);
  const res = await api.call('POST', `/api/damage-reports/${created.body.id}/dispute`, {
    token: tokens.m004, body: { reason: 'This charge is not mine.' },
    now: `${addDays(loan.end, 9)}T10:00:00Z`,
  });
  assert.equal(res.status, 409);
});

test('a dispute reason longer than 1000 characters is rejected', async () => {
  const loan = await collectedLoan('m009');
  const created = await report(loan);
  await settle(created.body.id, 2500, `${addDays(loan.end, 1)}T10:00:00Z`);
  const res = await api.call('POST', `/api/damage-reports/${created.body.id}/dispute`, {
    token: tokens.m009, body: { reason: 'x'.repeat(1001) },
    now: `${addDays(loan.end, 2)}T10:00:00Z`,
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'The dispute reason can be at most 1000 characters.');
});

test('a member cannot dispute another member report', async () => {
  const loan = await collectedLoan('m005');
  const created = await report(loan);
  await settle(created.body.id, 2500, `${addDays(loan.end, 1)}T10:00:00Z`);
  const res = await api.call('POST', `/api/damage-reports/${created.body.id}/dispute`, {
    token: tokens.m006, body: { reason: 'This charge is not mine.' },
    now: `${addDays(loan.end, 2)}T10:00:00Z`,
  });
  assert.equal(res.status, 404);
});

test('an unsettled report cannot be disputed', async () => {
  const loan = await collectedLoan('m007');
  const created = await report(loan);
  const res = await api.call('POST', `/api/damage-reports/${created.body.id}/dispute`, {
    token: tokens.m007, body: { reason: 'This charge is not mine.' },
    now: `${addDays(loan.end, 2)}T10:00:00Z`,
  });
  assert.equal(res.status, 409);
});

test('a report cannot be disputed twice', async () => {
  const loan = await collectedLoan('m008');
  const created = await report(loan);
  const settledAt = `${addDays(loan.end, 1)}T10:00:00Z`;
  await settle(created.body.id, 2500, settledAt);
  const request = (reason) => api.call('POST', `/api/damage-reports/${created.body.id}/dispute`, {
    token: tokens.m008, body: { reason }, now: `${addDays(loan.end, 2)}T10:00:00Z`,
  });
  assert.equal((await request('The charge is incorrect.')).status, 200);
  assert.equal((await request('I want to change my reason.')).status, 409);
});
