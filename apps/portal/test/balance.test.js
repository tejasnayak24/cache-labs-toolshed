import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBalance, feeFor } from '../src/balance.js';
import { formatMoney, parseRupees } from '../src/format.js';

const fee = (lateDays, dailyFeePaise, depositPaise, waived = false) => ({ lateDays, dailyFeePaise, depositPaise, waived });

test('fee is days late times the daily fee', () => {
  assert.equal(feeFor(fee(3, 5000, 100000)), 15000);
});

test('balance leaves out waived fees', () => {
  const fees = [fee(2, 5000, 100000), fee(4, 5000, 100000, true)];
  assert.equal(computeBalance(fees, 0), 10000);
});

test('balance subtracts payments and stops at zero', () => {
  assert.equal(computeBalance([fee(2, 5000, 100000)], 4000), 6000);
  assert.equal(computeBalance([fee(1, 5000, 100000)], 90000), 0);
});

test('money formatting and parsing', () => {
  assert.equal(formatMoney(25050), '₹250.50');
  assert.equal(parseRupees('250'), 25000);
  assert.equal(parseRupees('250.5'), 25050);
  assert.equal(parseRupees('abc'), null);
  assert.equal(parseRupees('0'), null);
});
