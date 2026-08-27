import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, memberEmail, staffEmail } from './helpers.js';
import { addDays, weekday } from '../src/rules.js';

let srv, api, staff;
const tokens = {};

test.before(async () => {
  srv = await startServer();
  api = client(srv.base);
  staff = await api.login(staffEmail('s01'));
  for (const id of ['m001', 'm002', 'm003', 'm004', 'm005', 'm006', 'm007']) {
    tokens[id] = await api.login(memberEmail(id));
  }
});
test.after(() => srv.stop());

async function tools() {
  return (await api.call('GET', '/api/tools', { token: staff })).body;
}

// Open days (Tuesday to Friday) in 2028, far from seeded data.
const tue = (n) => {
  let d = '2028-01-04'; // a Tuesday
  d = addDays(d, 7 * n);
  assert.equal(weekday(d), 2);
  return d;
};

test('login gives a token and a role', async () => {
  const r = await api.call('POST', '/api/login', { body: { email: 'm001@example.com' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.role, 'member');
  assert.equal(r.body.memberId, 'm001');
  const s = await api.call('POST', '/api/login', { body: { email: 's02@example.com' } });
  assert.equal(s.body.role, 'staff');
  const bad = await api.call('POST', '/api/login', { body: { email: 'nobody@example.com' } });
  assert.equal(bad.status, 404);
});

test('requests without a token get 401', async () => {
  assert.equal((await api.call('GET', '/api/tools')).status, 401);
});

test('reserve works and takes one unit', async () => {
  const t = (await tools()).find((x) => x.units === 1);
  const start = tue(0), end = addDays(start, 2);
  const r = await api.call('POST', '/api/reservations', { token: tokens.m001, body: { toolId: t.id, start, end } });
  assert.equal(r.status, 201);
  assert.equal(r.body.status, 'booked');
  assert.equal(r.body.depositPaise, t.depositPaise);
  const av = await api.call('GET', `/api/tools/${t.id}/availability?from=${start}&to=${end}`, { token: tokens.m001 });
  assert.deepEqual(av.body.map((d) => d.free), [0, 0, 0]);
});

test('no free unit: a second member gets 409', async () => {
  const t = (await tools()).find((x) => x.units === 1);
  const start = tue(1), end = addDays(start, 1);
  const a = await api.call('POST', '/api/reservations', { token: tokens.m001, body: { toolId: t.id, start, end } });
  assert.equal(a.status, 201);
  const b = await api.call('POST', '/api/reservations', { token: tokens.m002, body: { toolId: t.id, start: end, end: addDays(end, 1) } });
  assert.equal(b.status, 409);
  assert.match(b.body.error, /free/i);
});

test('a fourth active reservation is refused; a cancelled one frees a slot', async () => {
  const list = await tools();
  const made = [];
  for (let i = 0; i < 3; i++) {
    const start = tue(4 + i), end = addDays(start, 1);
    const r = await api.call('POST', '/api/reservations', { token: tokens.m004, body: { toolId: list[8 + i].id, start, end } });
    assert.equal(r.status, 201);
    made.push(r.body);
  }
  const fourth = await api.call('POST', '/api/reservations', { token: tokens.m004, body: { toolId: list[12].id, start: tue(8), end: addDays(tue(8), 1) } });
  assert.equal(fourth.status, 409);
  assert.match(fourth.body.error, /3/);
  const cancel = await api.call('POST', `/api/reservations/${made[0].id}/cancel`, { token: tokens.m004 });
  assert.equal(cancel.status, 200);
  const again = await api.call('POST', '/api/reservations', { token: tokens.m004, body: { toolId: list[12].id, start: tue(8), end: addDays(tue(8), 1) } });
  assert.equal(again.status, 201);
});

test('two members asking at once for the last unit: one wins', async () => {
  const t = (await tools()).find((x) => x.units === 1 && x.id !== 't01') || (await tools()).find((x) => x.units === 1);
  const start = tue(10), end = addDays(start, 1);
  const results = await Promise.all(['m005', 'm006', 'm007'].map((id) =>
    api.call('POST', '/api/reservations', { token: tokens[id], body: { toolId: t.id, start, end } })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
});

// Return and fees ---------------------------------------------------------

async function bookCollected(memberToken, toolId, start, end) {
  const r = await api.call('POST', '/api/reservations', { token: memberToken, body: { toolId, start, end } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const c = await api.call('POST', `/api/reservations/${r.body.id}/collect`, { token: staff });
  assert.equal(c.status, 200);
  return r.body;
}

test('waived fees leave the balance; payments reduce it; it never goes below zero', async () => {
  const t = (await tools())[16];
  const start = tue(15), end = addDays(start, 1);
  const r = await bookCollected(tokens.m005, t.id, start, end);
  const ret = await api.call('POST', `/api/reservations/${r.id}/return`, { token: tokens.m005, now: `${addDays(end, 2)}T10:00:00+05:30` });
  const fee = ret.body.feePaise;
  assert.ok(fee > 0);
  const before = (await api.call('GET', '/api/me/balance', { token: tokens.m005 })).body;
  const feeRow = before.fees.find((f) => f.reservationId === r.id);

  const pay = await api.call('POST', '/api/staff/members/m005/payments', { token: staff, body: { amountPaise: 1000 } });
  assert.equal(pay.status, 201);
  const afterPay = (await api.call('GET', '/api/me/balance', { token: tokens.m005 })).body;
  assert.equal(afterPay.balancePaise, before.balancePaise - 1000);

  const waive = await api.call('POST', `/api/staff/fees/${feeRow.id}/waive`, { token: staff });
  assert.equal(waive.status, 200);
  const afterWaive = (await api.call('GET', '/api/me/balance', { token: tokens.m005 })).body;
  assert.equal(afterWaive.balancePaise, Math.max(0, before.balancePaise - fee - 1000));
  assert.ok(afterWaive.balancePaise >= 0);
  assert.equal(afterWaive.fees.find((f) => f.id === feeRow.id).waived, true);

  await api.call('POST', '/api/staff/members/m005/payments', { token: staff, body: { amountPaise: 999999 } });
  const over = (await api.call('GET', '/api/me/balance', { token: tokens.m005 })).body;
  assert.equal(over.balancePaise, 0);
});

test('payments must be a positive whole number of paise', async () => {
  for (const amountPaise of [0, -5, 10.5, '100']) {
    const r = await api.call('POST', '/api/staff/members/m005/payments', { token: staff, body: { amountPaise } });
    assert.equal(r.status, 400, String(amountPaise));
  }
});

test('a member cannot read another member, and cannot act as staff', async () => {
  const t = (await tools())[17];
  const start = tue(16), end = addDays(start, 1);
  const mine = await api.call('POST', '/api/reservations', { token: tokens.m006, body: { toolId: t.id, start, end } });
  assert.equal(mine.status, 201);
  const other = await api.call('GET', `/api/reservations/${mine.body.id}`, { token: tokens.m007 });
  assert.equal(other.status, 404);
  assert.equal((await api.call('GET', `/api/reservations/${mine.body.id}`, { token: tokens.m006 })).status, 200);
  assert.equal((await api.call('POST', `/api/reservations/${mine.body.id}/cancel`, { token: tokens.m007 })).status, 404);
  assert.equal((await api.call('POST', `/api/reservations/${mine.body.id}/return`, { token: tokens.m007 })).status, 404);
  assert.equal((await api.call('GET', '/api/staff/members/m006', { token: tokens.m007 })).status, 403);
  assert.equal((await api.call('POST', `/api/reservations/${mine.body.id}/collect`, { token: tokens.m006 })).status, 403);
  assert.equal((await api.call('POST', '/api/staff/members/m006/payments', { token: tokens.m006, body: { amountPaise: 100 } })).status, 403);
  const list = await api.call('GET', '/api/me/reservations', { token: tokens.m007 });
  assert.ok(list.body.every((x) => x.memberId === 'm007'));
});

test('staff can read a member with balance and fees', async () => {
  const r = await api.call('GET', '/api/staff/members/m005', { token: staff });
  assert.equal(r.status, 200);
  assert.equal(r.body.id, 'm005');
  assert.equal(typeof r.body.balancePaise, 'number');
  assert.ok(Array.isArray(r.body.fees));
  assert.equal((await api.call('GET', '/api/staff/members/m999', { token: staff })).status, 404);
});
