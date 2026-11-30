// Indian money formatting (ported from v1 core.js). Negative uses a true minus (−).
const minus = (v) => (v < 0 ? '−' : '');

export const inr = (v) => {
  if (v == null || isNaN(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e7) return `${minus(v)}₹${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${minus(v)}₹${(a / 1e5).toFixed(1)} L`;
  return `${minus(v)}₹${Math.round(a).toLocaleString('en-IN')}`;
};
export const full = (v) => (v == null || isNaN(v) ? '—' : `${minus(v)}₹${Math.round(Math.abs(v)).toLocaleString('en-IN')}`);
export const pct = (v) => (v == null || isNaN(v) ? '—' : `${Math.round(v * 100)}%`);
export const num = (v) => (v == null || isNaN(v) ? '' : Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 }));
export const date = (s) => {
  if (!s) return '';
  const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z');
  return isNaN(d) ? String(s) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
export const daysPast = (s) => {
  if (!s) return null;
  const d = Date.parse(String(s).slice(0, 10) + 'T00:00:00Z');
  if (isNaN(d)) return null;
  const t = new Date();
  return Math.round((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - d) / 864e5);
};
export const status = (s) => String(s || '').replace(/_/g, ' ');
export const asOf = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');
