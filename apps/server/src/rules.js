// Business rules. Pure functions, no database access.

export const MAX_ACTIVE_RESERVATIONS = 3;
export const CLOSED_DATES = ['2026-05-01', '2026-08-15', '2026-10-02', '2026-10-20', '2026-11-08', '2026-12-25', '2027-01-01', '2027-01-14', '2027-01-26', '2027-02-19'];

// The library works in Asia/Kolkata (UTC+05:30, no daylight saving).
const LIBRARY_OFFSET_MINUTES = 330;
const DAY_MS = 24 * 60 * 60 * 1000;

// "2026-11-06" for the library day that contains this instant.
export function libraryDay(date) {
  return new Date(date.getTime() + LIBRARY_OFFSET_MINUTES * 60 * 1000).toISOString().slice(0, 10);
}

export function isValidDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function addDays(day, count) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);
}

// 0 = Sunday ... 6 = Saturday
export function weekday(day) {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

// Every day from `from` to `to`, both included.
export function eachDay(from, to) {
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

// The library is closed every Monday and on the listed dates.
export function isClosed(day, closedDates = CLOSED_DATES) {
  return weekday(day) === 1 || closedDates.includes(day);
}

// Whole days between the due date and the moment of return.
export function lateDays({ end, returnedAt }) {
  const returnedDay = libraryDay(returnedAt);
  if (returnedDay <= end) return 0;
  return eachDay(addDays(end, 1), returnedDay).filter((day) => !isClosed(day)).length;
}

// Late fee in whole paise: the daily fee for each day late, at most the deposit.
export function lateFee({ end, returnedAt, dailyFeePaise, depositPaise }) {
  const days = lateDays({ end, returnedAt });
  return Math.min(days * dailyFeePaise, depositPaise);
}

// Balance in paise: unwaived fees minus payments, never below zero.
export function balanceOf(fees, paidPaise) {
  const owed = fees.filter((fee) => !fee.waived).reduce((sum, fee) => sum + fee.amountPaise, 0);
  return Math.max(0, owed - paidPaise);
}
