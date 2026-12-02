import test from 'node:test';
import assert from 'node:assert/strict';
import { offerExpiryText, staffWaitlistPath } from '../src/waitlist.js';

test('staff waitlist path supports optional tool filtering', () => {
  assert.equal(staffWaitlistPath(), '/api/staff/waitlist');
  assert.equal(staffWaitlistPath(' t03 '), '/api/staff/waitlist?toolId=t03');
  assert.equal(staffWaitlistPath('t/03'), '/api/staff/waitlist?toolId=t%2F03');
});

test('staff waitlist displays expiry only for live offers', () => {
  const expiry = '2028-01-04T12:00:00.000Z';
  assert.equal(offerExpiryText({ status: 'offered', offerExpiresAt: expiry }), expiry);
  assert.equal(offerExpiryText({ status: 'waiting', offerExpiresAt: null }), '-');
});
