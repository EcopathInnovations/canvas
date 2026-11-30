// Week and month labels for the cash-paid views. Dates are 'YYYY-MM-DD' strings in India time.
const at = (s) => new Date(s + 'T00:00:00Z');

export const short = (s) => at(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const monthName = (s) => at(s).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const addDays = (s, n) => {
  const d = at(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const dayName = (s) => at(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

// view: 'daily' | 'weekly' | 'monthly' (true/false still accepted as monthly/weekly).
const viewOf = (v) => (v === true ? 'monthly' : v === false || v == null ? 'weekly' : v);

// A period row from the spend_periods calc → "Mon 1 Dec", "1 Dec – 7 Dec" or "December 2026".
export const periodName = (p, view) => {
  const v = viewOf(view);
  if (v === 'monthly') return monthName(p.from);
  if (v === 'daily') return dayName(p.from);
  return `${short(p.from)} – ${short(addDays(p.from, 6))}`;
};

// Dropdown label: "Today (…)", "Yesterday (…)", "This week (…)", "Last month (…)", then plain names.
export const periodOption = (p, i, view) => {
  const v = viewOf(view);
  const n = periodName(p, v);
  if (v === 'daily') return i === 0 ? `Today (${n})` : i === 1 ? `Yesterday (${n})` : n;
  const unit = v === 'monthly' ? 'month' : 'week';
  return i === 0 ? `This ${unit} (${n})` : i === 1 ? `Last ${unit} (${n})` : n;
};
