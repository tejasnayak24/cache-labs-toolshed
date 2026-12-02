// What the member owes, worked out from the fee list the server sends.
// Payments are taken off. The result is never below zero.
export function computeBalance(fees, paidPaise) {
  const owed = fees.filter((fee) => !fee.waived).reduce((sum, fee) => sum + fee.amountPaise, 0);
  return Math.max(0, owed - paidPaise);
}
