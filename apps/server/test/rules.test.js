import test from 'node:test';
import assert from 'node:assert/strict';
import { lateFee, libraryDay, balanceOf } from '../src/rules.js';

const base = { end: '2026-11-06', dailyFeePaise: 5000, depositPaise: 100000 };
// Library time is UTC+05:30, so 10:00 library time is 04:30 UTC.
const at = (day, hhmm) => new Date(`${day}T${hhmm}:00+05:30`);

test('libraryDay uses Asia/Kolkata', () => {
  assert.equal(libraryDay(new Date('2026-11-06T18:29:00Z')), '2026-11-06');
  assert.equal(libraryDay(new Date('2026-11-06T18:30:00Z')), '2026-11-07');
});

test('returned early on the due day is free', () => {
  for (const time of ['00:01', '01:30', '04:15']) {
    assert.equal(lateFee({ ...base, returnedAt: at('2026-11-06', time) }), 0, time);
  }
});

test('return after UTC midnight but during the due library day is free', () => {
  assert.equal(lateFee({ ...base, returnedAt: new Date('2026-11-06T00:01:00Z') }), 0);
});

test('returned before the due day is free', () => {
  assert.equal(lateFee({ ...base, returnedAt: at('2026-11-03', '09:00') }), 0);
});

test('one open day late costs one daily fee', () => {
  assert.equal(lateFee({ ...base, returnedAt: at('2026-11-07', '00:01') }), 5000);
});

test('late days exclude Mondays and configured holidays', () => {
  assert.equal(lateFee({ ...base, end: '2026-10-16', returnedAt: at('2026-10-21', '00:01') }), 15000);
});

test('total never exceeds the deposit', () => {
  const fee = lateFee({ ...base, depositPaise: 20000, returnedAt: at('2026-12-20', '11:00') });
  assert.equal(fee, 20000);
});

test('balanceOf ignores waived fees, subtracts payments, never below zero', () => {
  const fees = [
    { amountPaise: 5000, waived: false },
    { amountPaise: 7000, waived: true },
  ];
  assert.equal(balanceOf(fees, 0), 5000);
  assert.equal(balanceOf(fees, 2000), 3000);
  assert.equal(balanceOf(fees, 9000), 0);
});
