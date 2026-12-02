import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, memberEmail, staffEmail } from './helpers.js';
import { addDays } from '../src/rules.js';

let srv;
let api;
let members;
let staff;

test.before(async () => {
  srv = await startServer();
  api = client(srv.base);
  staff = await api.login(staffEmail('s01'));
  members = Object.fromEntries(await Promise.all(
    ['m001', 'm002', 'm003', 'm004', 'm005', 'm006'].map(async (id) => [id, await api.login(memberEmail(id))]),
  ));
});

test.after(() => srv.stop());

const range = (n) => {
  const start = addDays('2028-01-04', n * 7);
  return { start, end: addDays(start, 1) };
};

async function reserve(member, dates, toolId = 't03') {
  const result = await api.call('POST', '/api/reservations', {
    token: members[member], body: { toolId, ...dates },
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return result.body;
}

async function watch(member, dates, toolId = 't03') {
  return api.call('POST', `/api/tools/${toolId}/availability-watches`, {
    token: members[member], body: dates,
  });
}

test('a member can create a watch for an unavailable range and cannot duplicate it', async () => {
  const dates = range(0);
  await reserve('m002', dates);
  const created = await watch('m001', dates);
  assert.equal(created.status, 201);
  assert.equal(created.body.status, 'watching');
  assert.equal(created.body.memberId, 'm001');

  const duplicate = await watch('m001', dates);
  assert.equal(duplicate.status, 409);
  const mine = await api.call('GET', '/api/me/availability-watches', { token: members.m001 });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.length, 1);
});

test('watch creation validates dates and rejects an available range', async () => {
  const available = await watch('m003', range(2));
  assert.equal(available.status, 409);
  assert.match(available.body.error, /already available/i);

  for (const body of [
    { start: 'not-a-date', end: '2028-02-01' },
    { start: '2028-02-03', end: '2028-02-01' },
    { start: '2028-01-03', end: '2028-01-04' },
  ]) {
    const result = await watch('m003', body, 't04');
    assert.equal(result.status, 400, JSON.stringify(body));
  }
});

test('members only see and close their own watches', async () => {
  const dates = range(4);
  await reserve('m004', dates);
  const created = await watch('m005', dates);
  assert.equal(created.status, 201);

  const otherList = await api.call('GET', '/api/me/availability-watches', { token: members.m006 });
  assert.deepEqual(otherList.body, []);
  const foreignClose = await api.call('POST', `/api/availability-watches/${created.body.id}/close`, { token: members.m006 });
  assert.equal(foreignClose.status, 404);

  const closed = await api.call('POST', `/api/availability-watches/${created.body.id}/close`, {
    token: members.m005, now: '2028-02-01T10:00:00+05:30',
  });
  assert.equal(closed.status, 200);
  assert.equal(closed.body.status, 'closed');
  const mine = await api.call('GET', '/api/me/availability-watches', { token: members.m005 });
  assert.deepEqual(mine.body, []);
});

test('cancelling a reservation marks matching watches available', async () => {
  const dates = range(6);
  const reservation = await reserve('m001', dates);
  const created = await watch('m002', dates);
  assert.equal(created.body.status, 'watching');

  const cancelled = await api.call('POST', `/api/reservations/${reservation.id}/cancel`, { token: members.m001 });
  assert.equal(cancelled.status, 200);
  const mine = await api.call('GET', '/api/me/availability-watches', { token: members.m002 });
  assert.equal(mine.body[0].status, 'available');
  assert.ok(mine.body[0].availableAt);
});

test('returning a collected reservation marks matching watches available', async () => {
  const dates = range(8);
  const reservation = await reserve('m003', dates);
  const collected = await api.call('POST', `/api/reservations/${reservation.id}/collect`, { token: staff });
  assert.equal(collected.status, 200);
  const created = await watch('m004', dates);
  assert.equal(created.status, 201);

  const returned = await api.call('POST', `/api/reservations/${reservation.id}/return`, {
    token: members.m003, now: `${addDays(dates.end, 1)}T10:00:00+05:30`,
  });
  assert.equal(returned.status, 200);
  const mine = await api.call('GET', '/api/me/availability-watches', { token: members.m004 });
  assert.equal(mine.body[0].status, 'available');
});

test('a new reservation reverts an available watch to watching', async () => {
  const dates = range(16);
  const reservation = await reserve('m005', dates, 't11');
  const created = await watch('m006', dates, 't11');
  assert.equal(created.status, 201);

  await api.call('POST', `/api/reservations/${reservation.id}/cancel`, { token: members.m005 });
  const available = await api.call('GET', '/api/me/availability-watches', { token: members.m006 });
  assert.equal(available.body[0].status, 'available');
  assert.ok(available.body[0].availableAt);

  const replacement = await reserve('m001', dates, 't11');
  assert.ok(replacement.id);
  const unavailable = await api.call('GET', '/api/me/availability-watches', { token: members.m006 });
  assert.equal(unavailable.body[0].status, 'watching');
  assert.equal(unavailable.body[0].availableAt, null);
});

test('staff can view grouped demand and handle or close requests', async () => {
  const firstDates = range(10);
  const secondDates = range(12);
  await reserve('m005', firstDates, 't05');
  await reserve('m006', secondDates, 't05');
  const first = await watch('m001', firstDates, 't05');
  const second = await watch('m002', secondDates, 't05');
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);

  const memberView = await api.call('GET', '/api/staff/availability-watches', { token: members.m003 });
  assert.equal(memberView.status, 403);
  const queue = await api.call('GET', '/api/staff/availability-watches', { token: staff });
  assert.equal(queue.status, 200);
  const firstGroup = queue.body.find((group) => group.start === firstDates.start);
  assert.equal(firstGroup.count, 1);
  assert.equal(firstGroup.requests[0].memberId, 'm001');

  const handled = await api.call('POST', `/api/staff/availability-watches/${first.body.id}/handle`, { token: staff });
  assert.equal(handled.status, 200);
  assert.equal(handled.body.status, 'handled');
  const closed = await api.call('POST', `/api/staff/availability-watches/${second.body.id}/close`, { token: staff });
  assert.equal(closed.status, 200);
  assert.equal(closed.body.status, 'closed');
  const empty = await api.call('GET', '/api/staff/availability-watches', { token: staff });
  assert.ok(!empty.body.some((group) => group.requests.some((request) => [first.body.id, second.body.id].includes(request.id))));
});

test('watch routes preserve authentication requirements', async () => {
  const dates = range(14);
  assert.equal((await api.call('GET', '/api/me/availability-watches')).status, 401);
  assert.equal((await api.call('GET', '/api/staff/availability-watches')).status, 401);
  const available = await api.call('POST', '/api/tools/t03/availability-watches', { body: dates });
  assert.equal(available.status, 401);
});
