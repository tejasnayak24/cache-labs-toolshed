import test from 'node:test';
import assert from 'node:assert/strict';
import { waitlistActionPath, waitlistStatusText } from '../src/waitlist.js';

test('member waitlist actions use the required API paths', () => {
  assert.equal(waitlistActionPath(7, 'accept'), '/api/waitlist/7/accept');
  assert.equal(waitlistActionPath(7, 'decline'), '/api/waitlist/7/decline');
  assert.equal(waitlistActionPath(7, 'leave'), '/api/waitlist/7');
});

test('member waitlist shows offer expiry only for an offered entry', () => {
  assert.equal(waitlistStatusText({ status: 'offered', offerExpiresAt: '2028-01-04T12:00:00.000Z' }), 'Offer expires 2028-01-04T12:00:00.000Z');
  assert.equal(waitlistStatusText({ status: 'waiting', offerExpiresAt: null }), 'waiting');
});
