import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBalance } from '../src/balance.js';
import { formatMoney } from '../src/format.js';

test('balance adds up fees that are not waived', () => {
  const fees = [{ amountPaise: 5000, waived: false }, { amountPaise: 3000, waived: false }];
  assert.equal(computeBalance(fees, 0), 8000);
});

test('waived fees do not contribute to the member balance', () => {
  const fees = [{ amountPaise: 5000, waived: false }, { amountPaise: 3000, waived: true }];
  assert.equal(computeBalance(fees, 0), 5000);
});

test('payments reduce the balance and it stops at zero', () => {
  const fees = [{ amountPaise: 5000, waived: false }];
  assert.equal(computeBalance(fees, 2000), 3000);
  assert.equal(computeBalance(fees, 9000), 0);
});

test('money formatting', () => {
  assert.equal(formatMoney(25050), '₹250.50');
});
