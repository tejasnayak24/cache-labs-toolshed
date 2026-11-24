import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBalance, feeFor } from '../src/balance.js';

test('a damage charge counts as its own amount', () => {
  const damage = { kind: 'damage', amountPaise: 12500, lateDays: 3, dailyFeePaise: 5000, depositPaise: 100000, waived: false };
  assert.equal(feeFor(damage), 12500);
});

test('balance adds a damage charge to late fees and leaves it out when waived', () => {
  const late = { kind: 'late', amountPaise: 10000, lateDays: 2, dailyFeePaise: 5000, depositPaise: 100000, waived: false };
  const damage = { kind: 'damage', amountPaise: 3000, lateDays: 2, dailyFeePaise: 5000, depositPaise: 100000, waived: false };
  assert.equal(computeBalance([late, damage], 0), 13000);
  assert.equal(computeBalance([late, { ...damage, waived: true }], 0), 10000);
});
