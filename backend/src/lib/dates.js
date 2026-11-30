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

// How far back the cash-out data goes: this week plus the 7 before it.
export const WEEKS_BACK = 8;
export const cashWindowStart = (today) => addDays(mondayOf(today), -7 * (WEEKS_BACK - 1));
