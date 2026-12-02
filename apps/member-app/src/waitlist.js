export function waitlistActionPath(id, action) {
  return action === 'leave' ? `/api/waitlist/${id}` : `/api/waitlist/${id}/${action}`;
}

export function waitlistStatusText(entry) {
  return entry.status === 'offered' && entry.offerExpiresAt
    ? `Offer expires ${entry.offerExpiresAt}`
    : entry.status;
}
