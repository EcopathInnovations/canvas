// Week and month labels for the cash-paid views. Dates are 'YYYY-MM-DD' strings in India time.
const at = (s) => new Date(s + 'T00:00:00Z');

export const short = (s) => at(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const monthName = (s) => at(s).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const addDays = (s, n) => {
  const d = at(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// A period row from the spend_periods calc → "1 Dec – 7 Dec" or "December 2026".
export const periodName = (p, monthly) => (monthly ? monthName(p.from) : `${short(p.from)} – ${short(addDays(p.from, 6))}`);

// Dropdown label: "This week (…)", "Last week (…)", then plain names.
export const periodOption = (p, i, monthly) => {
  const unit = monthly ? 'month' : 'week';
  const n = periodName(p, monthly);
  return i === 0 ? `This ${unit} (${n})` : i === 1 ? `Last ${unit} (${n})` : n;
};
