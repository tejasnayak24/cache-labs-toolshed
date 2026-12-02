import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, memberEmail, staffEmail } from './helpers.js';
import { addDays } from '../src/rules.js';

let srv;
let api;
let staff;
const members = {};

test.before(async () => {
  srv = await startServer();
  api = client(srv.base);
  staff = await api.login(staffEmail('s01'));
  for (let i = 1; i <= 40; i++) members[`m${String(i).padStart(3, '0')}`] = await api.login(memberEmail(`m${String(i).padStart(3, '0')}`));
});

test.after(() => srv.stop());

const dates = (n, length = 1) => {
  const start = addDays('2028-01-04', n * 7);
  return { start, end: addDays(start, length) };
};

async function reserve(member, toolId, range, now) {
  const result = await api.call('POST', '/api/reservations', { token: members[member], body: { toolId, ...range }, now });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return result.body;
}

async function join(member, toolId, range, now) {
  return api.call('POST', `/api/tools/${toolId}/waitlist`, { token: members[member], body: range, now });
}

test('member joins a waitlist and receives a FIFO position', async () => {
  const range = dates(0);
  await reserve('m001', 't03', range);
  const first = await join('m002', 't03', range);
  assert.equal(first.status, 201);
  assert.equal(first.body.position, 1);
  const mine = await api.call('GET', '/api/me/waitlist', { token: members.m002 });
  assert.deepEqual(mine.body, [{ id: first.body.id, toolId: 't03', start: range.start, end: range.end, status: 'waiting', offerExpiresAt: null }]);
});

test('waitlist validates dates, closed endpoints, range length and available ranges', async () => {
  for (const body of [
    { start: 'not-a-date', end: '2028-02-01' },
    { start: '2028-02-03', end: '2028-02-01' },
    { start: '2028-01-03', end: '2028-01-04' },
    { start: '2028-01-04', end: addDays('2028-01-04', 93) },
  ]) {
    const result = await join('m003', 't04', body);
    assert.equal(result.status, 400, JSON.stringify(body));
  }
  const available = await join('m003', 't04', dates(2));
  assert.equal(available.status, 409);
});

test('cancellation offers the earliest complete-range match and live offers block reservations', async () => {
  const range = dates(4, 2);
  const first = await reserve('m004', 't05', range);
  const second = await join('m005', 't05', range);
  const third = await join('m006', 't05', range);
  assert.equal(second.status, 201);
  assert.equal(third.status, 201);
  await api.call('POST', `/api/reservations/${first.id}/cancel`, { token: members.m004 });
  const mine = await api.call('GET', '/api/me/waitlist', { token: members.m005 });
  assert.equal(mine.body[0].status, 'offered');
  assert.ok(mine.body[0].offerExpiresAt);
  const blocked = await api.call('POST', '/api/reservations', { token: members.m007, body: { toolId: 't05', ...range } });
  assert.equal(blocked.status, 409);
  const queue = await api.call('GET', '/api/staff/waitlist?toolId=t05', { token: staff });
  assert.deepEqual(queue.body.map((entry) => [entry.memberId, entry.status]), [['m005', 'offered'], ['m006', 'waiting']]);
});

test('decline passes the offer on and acceptance creates a reservation', async () => {
  const range = dates(6);
  const reservation = await reserve('m008', 't11', range);
  const first = await join('m009', 't11', range);
  const second = await join('m010', 't11', range);
  await api.call('POST', `/api/reservations/${reservation.id}/cancel`, { token: members.m008 });
  const declined = await api.call('POST', `/api/waitlist/${first.body.id}/decline`, { token: members.m009 });
  assert.equal(declined.status, 200);
  const offered = await api.call('GET', '/api/me/waitlist', { token: members.m010 });
  assert.equal(offered.body[0].status, 'offered');
  const accepted = await api.call('POST', `/api/waitlist/${second.body.id}/accept`, { token: members.m010 });
  assert.equal(accepted.status, 201);
  const reservationView = await api.call('GET', `/api/reservations/${accepted.body.reservationId}`, { token: members.m010 });
  assert.equal(reservationView.body.status, 'booked');
  const history = await api.call('GET', '/api/me/waitlist', { token: members.m010 });
  assert.equal(history.body[0].status, 'accepted');
});

test('early return offers a matching waitlist entry', async () => {
  const range = dates(8);
  const reservation = await reserve('m011', 't12', range);
  await api.call('POST', `/api/reservations/${reservation.id}/collect`, { token: staff });
  const entry = await join('m012', 't12', range);
  const returned = await api.call('POST', `/api/reservations/${reservation.id}/return`, {
    token: members.m011, now: '2028-04-01T10:00:00Z',
  });
  assert.equal(returned.status, 200);
  const mine = await api.call('GET', '/api/me/waitlist', { token: members.m012 });
  assert.equal(mine.body.find((x) => x.id === entry.body.id).status, 'offered');
});

test('offers expire after two hours and cannot be accepted', async () => {
  const range = dates(10);
  const reservation = await reserve('m013', 't13', range);
  const first = await join('m014', 't13', range, '2028-03-01T10:00:00Z');
  const second = await join('m015', 't13', range, '2028-03-01T10:00:00Z');
  await api.call('POST', `/api/reservations/${reservation.id}/cancel`, { token: members.m013, now: '2028-03-01T10:00:00Z' });
  const expired = await api.call('POST', `/api/waitlist/${first.body.id}/accept`, { token: members.m014, now: '2028-03-01T12:00:00Z' });
  assert.equal(expired.status, 409);
  const next = await api.call('GET', '/api/me/waitlist', { token: members.m015, now: '2028-03-01T12:00:00Z' });
  assert.equal(next.body.find((x) => x.id === second.body.id).status, 'offered');
});

test('member can leave waiting or offered entries and cannot access another member entry', async () => {
  const range = dates(12);
  const reservation = await reserve('m001', 't14', range);
  const waiting = await join('m002', 't14', range);
  assert.equal((await api.call('DELETE', `/api/waitlist/${waiting.body.id}`, { token: members.m003 })).status, 404);
  const left = await api.call('DELETE', `/api/waitlist/${waiting.body.id}`, { token: members.m002 });
  assert.equal(left.status, 200);
  assert.equal((await api.call('GET', '/api/me/waitlist', { token: members.m002 })).body.find((x) => x.id === waiting.body.id).status, 'left');
  const offered = await join('m003', 't14', range);
  await api.call('POST', `/api/reservations/${reservation.id}/cancel`, { token: members.m001 });
  const offeredLeave = await api.call('DELETE', `/api/waitlist/${offered.body.id}`, { token: members.m003 });
  assert.equal(offeredLeave.status, 200);
  assert.equal((await api.call('GET', '/api/me/waitlist', { token: members.m003 })).body.find((x) => x.id === offered.body.id).status, 'left');
});

test('acceptance enforces the active reservation limit', async () => {
  const range = dates(14);
  await reserve('m004', 't10', range);
  await reserve('m004', 't11', range);
  await reserve('m004', 't12', range);
  const blocked = await reserve('m005', 't24', range);
  const entry = await join('m004', 't24', range);
  await api.call('POST', `/api/reservations/${blocked.id}/cancel`, { token: members.m005 });
  const accepted = await api.call('POST', `/api/waitlist/${entry.body.id}/accept`, { token: members.m004 });
  assert.equal(accepted.status, 409);
});

test('concurrent duplicate joins create only one active entry', async () => {
  const range = dates(16);
  await reserve('m006', 't14', range);
  const results = await Promise.all([join('m007', 't14', range), join('m007', 't14', range)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
});

test('authorization is enforced for waitlist endpoints and staff can remove entries', async () => {
  const range = dates(18);
  await reserve('m008', 't15', range);
  const entry = await join('m009', 't15', range);
  assert.equal((await api.call('GET', '/api/me/waitlist')).status, 401);
  assert.equal((await api.call('GET', '/api/staff/waitlist')).status, 401);
  assert.equal((await api.call('GET', '/api/me/waitlist', { token: staff })).status, 403);
  assert.equal((await api.call('GET', '/api/staff/waitlist', { token: members.m010 })).status, 403);
  const removed = await api.call('DELETE', `/api/staff/waitlist/${entry.body.id}`, { token: staff });
  assert.equal(removed.status, 200);
  assert.equal((await api.call('GET', '/api/me/waitlist', { token: members.m009 })).body.find((x) => x.id === entry.body.id).status, 'left');
});

test('joining behind a live offer reports the offered entry in the position', async () => {
  const range = dates(20);
  const reservations = await Promise.all(['m016', 'm017', 'm018'].map((member) => reserve(member, 't20', range)));
  const first = await join('m019', 't20', range);
  await api.call('POST', `/api/reservations/${reservations[0].id}/cancel`, { token: members.m016 });
  const second = await join('m020', 't20', range);
  assert.equal(second.body.position, 2);
});

test('two units can produce two distinct live offers', async () => {
  const range = dates(21);
  const reservations = await Promise.all(['m021', 'm022', 'm023'].map((member) => reserve(member, 't20', range)));
  const first = await join('m024', 't20', range);
  const second = await join('m025', 't20', range);
  await api.call('POST', `/api/reservations/${reservations[0].id}/cancel`, { token: members.m021 });
  await api.call('POST', `/api/reservations/${reservations[1].id}/cancel`, { token: members.m022 });
  const queue = await api.call('GET', '/api/staff/waitlist?toolId=t20', { token: staff });
  const offered = queue.body.filter((entry) => [first.body.id, second.body.id].includes(entry.id));
  assert.deepEqual(offered.map((entry) => entry.status), ['offered', 'offered']);
});

test('staff removal and member leaving an offer promote the next matching entry', async () => {
  const staffRange = dates(22);
  const staffReservation = await reserve('m031', 't13', staffRange);
  const staffFirst = await join('m032', 't13', staffRange);
  const staffNext = await join('m033', 't13', staffRange);
  await api.call('POST', `/api/reservations/${staffReservation.id}/cancel`, { token: members.m031 });
  await api.call('DELETE', `/api/staff/waitlist/${staffFirst.body.id}`, { token: staff });
  const staffView = await api.call('GET', '/api/me/waitlist', { token: members.m033 });
  assert.equal(staffView.body.find((entry) => entry.id === staffNext.body.id).status, 'offered');

  const memberRange = dates(23);
  const memberReservation = await reserve('m034', 't14', memberRange);
  const memberFirst = await join('m035', 't14', memberRange);
  const memberNext = await join('m036', 't14', memberRange);
  await api.call('POST', `/api/reservations/${memberReservation.id}/cancel`, { token: members.m034 });
  await api.call('DELETE', `/api/waitlist/${memberFirst.body.id}`, { token: members.m035 });
  const memberView = await api.call('GET', '/api/me/waitlist', { token: members.m036 });
  assert.equal(memberView.body.find((entry) => entry.id === memberNext.body.id).status, 'offered');
});

test('availability requests process expiry and promote the next entry', async () => {
  const range = dates(24);
  const reservations = await Promise.all(['m037', 'm038'].map((member) => reserve(member, 't23', range)));
  const first = await join('m039', 't23', range, '2028-06-01T10:00:00Z');
  const second = await join('m040', 't23', range, '2028-06-01T10:00:00Z');
  await api.call('POST', `/api/reservations/${reservations[0].id}/cancel`, { token: members.m037, now: '2028-06-01T10:00:00Z' });
  const availability = await api.call('GET', `/api/tools/t23/availability?from=${range.start}&to=${range.end}`, { token: members.m037, now: '2028-06-01T12:00:00Z' });
  assert.equal(availability.status, 200);
  const firstView = await api.call('GET', '/api/me/waitlist', { token: members.m039, now: '2028-06-01T12:00:00Z' });
  const secondView = await api.call('GET', '/api/me/waitlist', { token: members.m040, now: '2028-06-01T12:00:00Z' });
  assert.equal(firstView.body.find((entry) => entry.id === first.body.id).status, 'expired');
  assert.equal(secondView.body.find((entry) => entry.id === second.body.id).status, 'offered');
});

test('direct reservation attempts process expiry before checking held capacity', async () => {
  const range = dates(25);
  const reservation = await reserve('m011', 't24', range);
  const first = await join('m012', 't24', range, '2028-06-02T10:00:00Z');
  const second = await join('m013', 't24', range, '2028-06-02T10:00:00Z');
  await api.call('POST', `/api/reservations/${reservation.id}/cancel`, { token: members.m011, now: '2028-06-02T10:00:00Z' });
  const direct = await api.call('POST', '/api/reservations', { token: members.m014, body: { toolId: 't24', ...range }, now: '2028-06-02T12:00:00Z' });
  assert.equal(direct.status, 409);
  const firstView = await api.call('GET', '/api/me/waitlist', { token: members.m012, now: '2028-06-02T12:00:00Z' });
  const secondView = await api.call('GET', '/api/me/waitlist', { token: members.m013, now: '2028-06-02T12:00:00Z' });
  assert.equal(firstView.body.find((entry) => entry.id === first.body.id).status, 'expired');
  assert.equal(secondView.body.find((entry) => entry.id === second.body.id).status, 'offered');
});

test('an unavailable interior day prevents a match until that day is free', async () => {
  const range = dates(26, 2);
  const middle = { start: addDays(range.start, 1), end: addDays(range.start, 1) };
  const reservation = await reserve('m015', 't16', middle);
  const entry = await join('m016', 't16', range);
  assert.equal(entry.status, 201);
  const waiting = await api.call('GET', '/api/me/waitlist', { token: members.m016 });
  assert.equal(waiting.body.find((item) => item.id === entry.body.id).status, 'waiting');
  await api.call('POST', `/api/reservations/${reservation.id}/cancel`, { token: members.m015 });
  const offered = await api.call('GET', '/api/me/waitlist', { token: members.m016 });
  assert.equal(offered.body.find((item) => item.id === entry.body.id).status, 'offered');
});

test('concurrent expiry refreshes create only one next offer', async () => {
  const range = dates(27);
  const reservation = await reserve('m031', 't16', range);
  const first = await join('m032', 't16', range, '2028-06-03T10:00:00Z');
  const second = await join('m033', 't16', range, '2028-06-03T10:00:00Z');
  await api.call('POST', `/api/reservations/${reservation.id}/cancel`, { token: members.m031, now: '2028-06-03T10:00:00Z' });
  await Promise.all([
    api.call('GET', '/api/staff/waitlist?toolId=t16', { token: staff, now: '2028-06-03T12:00:00Z' }),
    api.call('GET', '/api/me/waitlist', { token: members.m031, now: '2028-06-03T12:00:00Z' }),
  ]);
  const queue = await api.call('GET', '/api/staff/waitlist?toolId=t16', { token: staff, now: '2028-06-03T12:00:00Z' });
  const entries = queue.body.filter((entry) => [first.body.id, second.body.id].includes(entry.id));
  assert.deepEqual(entries.map((entry) => entry.status), ['offered']);
  const expired = await api.call('GET', '/api/me/waitlist', { token: members.m032, now: '2028-06-03T12:00:00Z' });
  assert.equal(expired.body.find((entry) => entry.id === first.body.id).status, 'expired');
});

test('expired acceptance validation commits expiry and promotion before rejecting at the active limit', async () => {
  const range = dates(28);
  await Promise.all([
    reserve('m040', 't16', range),
    reserve('m040', 't17', range),
  ]);
  const held = await reserve('m032', 't13', range);
  const first = await join('m040', 't13', range, '2028-06-04T10:00:00Z');
  const second = await join('m039', 't13', range, '2028-06-04T10:00:00Z');
  await api.call('POST', `/api/reservations/${held.id}/cancel`, { token: members.m032, now: '2028-06-04T10:00:00Z' });
  const accepted = await api.call('POST', `/api/waitlist/${first.body.id}/accept`, { token: members.m040, now: '2028-06-04T12:01:00Z' });
  assert.equal(accepted.status, 409);
  const firstView = await api.call('GET', '/api/me/waitlist', { token: members.m040, now: '2028-06-04T12:01:00Z' });
  const secondView = await api.call('GET', '/api/me/waitlist', { token: members.m039, now: '2028-06-04T12:01:00Z' });
  assert.equal(firstView.body.find((entry) => entry.id === first.body.id).status, 'expired');
  assert.equal(secondView.body.find((entry) => entry.id === second.body.id).status, 'offered');
  await api.call('POST', `/api/waitlist/${second.body.id}/decline`, { token: members.m039, now: '2028-06-04T12:01:00Z' });
  const available = await reserve('m038', 't13', range, '2028-06-04T12:01:00Z');
  assert.ok(available.id);
});
