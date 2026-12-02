// What a member owes, worked out from the fee rows the server sends.

// The fee for one reservation: the daily fee for each late day.
// A damage charge is a fixed amount set by staff.
export function feeFor(fee) {
  if (fee.kind === 'damage') return fee.amountPaise;
  return fee.lateDays * fee.dailyFeePaise;
}

// Waived fees do not count. Payments are taken off. The result is never below zero.
export function computeBalance(fees, paidPaise) {
  const owed = fees.filter((fee) => !fee.waived).reduce((sum, fee) => sum + feeFor(fee), 0);
  return Math.max(0, owed - paidPaise);
}
