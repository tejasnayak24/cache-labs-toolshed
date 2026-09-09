// Money is kept in whole paise and shown in rupees.
export function formatMoney(paise) {
  const rupees = paise / 100;
  return '₹' + rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// "250" or "250.50" typed by staff -> 25000 paise. Returns null if it is not a valid amount.
export function parseRupees(text) {
  const clean = String(text).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const paise = Math.round(parseFloat(clean) * 100);
  return paise > 0 ? paise : null;
}

export function formatDay(day) {
  const d = new Date(`${day}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
