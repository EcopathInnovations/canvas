// Calendar helpers in India time. The server runs in UTC, so "today" must be worked out
// for Asia/Kolkata or it is a day behind until 5:30 AM IST. Dates are 'YYYY-MM-DD' strings.

export const istToday = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const toUtc = (s) => new Date(`${s}T00:00:00Z`);
const fmt = (d) => d.toISOString().slice(0, 10);

export const addDays = (s, n) => {
  const d = toUtc(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
};

// Monday of the week that contains s (weeks run Monday to Sunday).
export const mondayOf = (s) => addDays(s, -((toUtc(s).getUTCDay() + 6) % 7));

// Financial year starts 1 April.
export const fyStart = (s) => {
  const [y, m] = s.split('-').map(Number);
  return `${m >= 4 ? y : y - 1}-04-01`;
};

// First day of the month that contains s, and of the month n months later (n may be negative).
export const monthStart = (s, n = 0) => {
  const [y, m] = s.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return fmt(d);
};
export const monthEnd = (s) => addDays(monthStart(s, 1), -1);

// How far back the cash-out data goes: this week plus the 7 before it, and this month plus
// the 2 before it, whichever reaches further.
export const WEEKS_BACK = 8;
export const MONTHS_BACK = 3;
// The Monthly Report covers this month and the 11 before it, but never before the company
// started: Eco Path Innovation Pvt Ltd took over from the LLP on 10 June 2026.
export const REPORT_MONTHS = 12;
export const COMPANY_START = '2026-06-10';
export const cashWindowStart = (today) => {
  const w = addDays(mondayOf(today), -7 * (WEEKS_BACK - 1));
  const m = monthStart(today, -(MONTHS_BACK - 1));
  return w < m ? w : m;
};
