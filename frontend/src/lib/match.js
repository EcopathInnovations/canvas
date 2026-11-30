// Copy of backend/src/calcs/match.js — keep the two in step.
// Loose name match used to tie a PO's free-text "Customer" field to a Zoho client (v1 ecMatch).
// Known weakness: short or generic names can match the wrong client. Fix at the source by
// making the PO Customer field a picklist (docs: suggested fixes).
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function nameMatches(name, text) {
  const a = norm(name);
  const b = norm(text);
  if (!a || b.length < 3) return false;
  return a.includes(b) || b.includes(a);
}
