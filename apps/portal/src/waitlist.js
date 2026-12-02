export function staffWaitlistPath(toolId = '') {
  const value = toolId.trim();
  return value ? `/api/staff/waitlist?toolId=${encodeURIComponent(value)}` : '/api/staff/waitlist';
}

export function offerExpiryText(entry) {
  return entry.status === 'offered' && entry.offerExpiresAt ? entry.offerExpiresAt : '-';
}
