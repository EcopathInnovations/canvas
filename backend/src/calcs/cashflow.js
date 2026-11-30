// Monthly Report: cash in and cash out by calendar month (asked for by the founders on 2026-11-30).
// Cash basis, from bank, cash and card transactions, India time:
// - Money in from clients is customer payments received (and sales receipts). That is the
//   "revenue" line here: cash collected, not amounts invoiced.
// - Money out uses the agreed spending definitions in spend.js (classify), grouped into
//   salaries, reimbursements, vendor payments and other expenses.
// - Transfers between ECOPATH's own accounts are left out on both sides. Capital, loans and
//   refunds to clients are shown apart, as they are neither revenue nor spending. Opening
//   balance entries are left out.
import { classify, isPayrollAccount, isCashInHand } from './spend.js';
import { istToday, monthStart, monthEnd, REPORT_MONTHS, COMPANY_START } from '../lib/dates.js';

// Money in, by Zoho transaction type.
const IN_TYPES = {
  customer_payment: ['clients', 'Received from clients'],
  sales_without_invoices: ['clients', 'Received from clients'],
  retainer_payment: ['clients', 'Advances received from clients'],
  interest_income: ['other_in', 'Interest and other income'],
  other_income: ['other_in', 'Interest and other income'],
  expense_refund: ['other_in', 'Refunds and recoveries'],
  vendor_credit_refund: ['other_in', 'Refunds and recoveries'],
  vendor_payment_refund: ['other_in', 'Refunds and recoveries'],
  vendorpayment_refund: ['other_in', 'Refunds and recoveries'],
  wage_recovery: ['other_in', 'Refunds and recoveries'],
  owner_contribution: ['capital_in', 'Capital put in'],
  deposit: ['capital_in', 'Deposits, capital and loans received'],
};

// One transaction → the report line it belongs to, or null if it is left out.
// Each line: { line, group, label }.
export function cashLine(t, vpay) {
  // Opening balances are bookkeeping entries made when an account was set up, not cash moving.
  if (t.type === 'opening_balance') return null;
  if (!t.out) {
    if (isPayrollAccount(t.account) || t.type === 'transfer_fund') return null;
    const hit = IN_TYPES[t.type];
    if (hit) return { group: hit[0], label: hit[1] };
    if (/loan/i.test(t.type)) return { group: 'capital_in', label: 'Deposits, capital and loans received' };
    return { group: 'other_in', label: `Other money in (${t.type_label || t.type || 'unknown'})` };
  }
  const c = classify(t, vpay);
  if (!c) return null;
  if (!c.counted) {
    if (/transfers/i.test(c.category)) return null;
    return { group: 'other_out', label: c.category };
  }
  if (c.salary) return { group: 'salary', label: 'Salaries' };
  if (/reimburs/i.test(c.category) || /reimburs/i.test(t.offset)) return { group: 'reimb', label: c.category };
  if (/^Vendor /.test(c.category)) return { group: 'vendor', label: c.category };
  return { group: 'other_exp', label: c.category };
}

// Every transaction that counts, with its line, group and sign (+1 in, −1 out).
const lines = (txns, vpayments) => {
  const vpay = new Map(vpayments.map((p) => [String(p.payment_id), p]));
  const out = [];
  for (const t of txns) {
    // classify() counts money arriving in the payroll account as salary paid out.
    if (isPayrollAccount(t.account) && !t.out) {
      const c = classify(t, vpay);
      if (c?.counted) out.push({ ...t, ...c, group: 'salary', label: 'Salaries', sign: -1 });
      continue;
    }
    const l = cashLine(t, vpay);
    if (!l) continue;
    const c = t.out ? classify(t, vpay) : null;
    out.push({ ...t, detail: c?.detail || t.description || t.payee, ...l, sign: t.out ? -1 : 1 });
  }
  return out;
};

// Report layout: groups in order, with the money-in and money-out subtotals and the nets.
export const GROUPS = [
  { key: 'clients', section: 'in', label: 'Received from clients' },
  { key: 'other_in', section: 'in', label: 'Other money in' },
  { key: 'salary', section: 'out', label: 'Salaries' },
  { key: 'reimb', section: 'out', label: 'Reimbursements' },
  { key: 'vendor', section: 'out', label: 'Vendor payments' },
  { key: 'other_exp', section: 'out', label: 'Other expenses' },
  { key: 'capital_in', section: 'fin', label: 'Capital and loans received' },
  { key: 'other_out', section: 'fin', label: 'Loans, drawings and refunds paid' },
];

const todayOf = (p) => (p && /^\d{4}-\d{2}-\d{2}$/.test(p.today || '') ? p.today : istToday());
// Last 12 months, oldest first, from the month the company started.
const monthsOf = (today) =>
  Array.from({ length: REPORT_MONTHS }, (_, i) => monthStart(today, i - (REPORT_MONTHS - 1))).filter((m) => m >= monthStart(COMPANY_START));

export const cashflowCalcs = {
  cashflow_detail: {
    title: 'Monthly Report: transactions',
    description: 'Each bank, cash and card transaction in the last 12 months with the Monthly Report line it counts under. Transfers between ECOPATH accounts are left out.',
    inputs: ['cash_12m', 'vpayments'],
    fn: (txns, vpayments) => lines(txns, vpayments).sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount),
  },
  monthly_report: {
    title: 'Monthly Report: cash in and out',
    description: 'Cash received and paid by calendar month, last 12 months (from June 2026, when the company started), India time, from bank, cash and card accounts in Zoho Books. Money in from clients is payments received, not invoiced. Money out follows the agreed spending definitions. Transfers between ECOPATH accounts are left out; capital, loans and refunds are shown apart.',
    inputs: ['cash_12m', 'vpayments'],
    params: ['today'],
    // One row per line: group header, its lines, subtotals and nets. Amounts are positive;
    // `sign` says whether the row is money in (+1) or out (−1). Months oldest first.
    fn: (txns, vpayments, p) => {
      const months = monthsOf(todayOf(p));
      const idx = (d) => months.indexOf(d.slice(0, 8) + '01');
      const rows = lines(txns, vpayments).filter((r) => idx(r.date) >= 0);
      const zero = () => months.map(() => 0);
      const add = (arr, r) => { arr[idx(r.date)] += r.amount; };
      const row = (o, by) => ({ ...o, months: by.map((amount, i) => ({ month: months[i], amount })), total: by.reduce((s, v) => s + v, 0) });
      const out = [];
      const sectionTotals = { in: zero(), out: zero(), fin: zero() };
      for (const g of GROUPS) {
        const mine = rows.filter((r) => r.group === g.key);
        const gBy = zero();
        const byLabel = new Map();
        for (const r of mine) {
          add(gBy, r);
          if (!byLabel.has(r.label)) byLabel.set(r.label, zero());
          add(byLabel.get(r.label), r);
          sectionTotals[g.section][idx(r.date)] += r.sign * r.amount;
        }
        const sign = g.section === 'out' || g.key === 'other_out' ? -1 : 1;
        out.push(row({ key: g.key, group: g.key, section: g.section, label: g.label, kind: 'group', sign, n: mine.length }, gBy));
        const subs = [...byLabel.entries()].sort((a, b) => b[1].reduce((s, v) => s + v, 0) - a[1].reduce((s, v) => s + v, 0));
        // Show the breakdown only when it adds something beyond the group's own name.
        if (subs.length > 1 || (subs.length === 1 && subs[0][0] !== g.label)) {
          for (const [label, by] of subs) out.push(row({ key: `${g.key}:${label}`, group: g.key, section: g.section, label, kind: 'line', sign }, by));
        }
        if (g.key === 'other_in') out.push(row({ key: 'total_in', section: 'in', label: 'Total money in', kind: 'total', sign: 1 }, sectionTotals.in));
        if (g.key === 'other_exp') {
          out.push(row({ key: 'total_out', section: 'out', label: 'Total paid out', kind: 'total', sign: -1 }, sectionTotals.out.map((v) => -v)));
          out.push(row({ key: 'net_operating', section: 'net', label: 'Net cash from operations', kind: 'net', sign: 1 }, sectionTotals.in.map((v, i) => v + sectionTotals.out[i])));
        }
      }
      out.push(row({ key: 'net_all', section: 'net', label: 'Net change in cash', kind: 'net', sign: 1 }, months.map((_, i) => sectionTotals.in[i] + sectionTotals.out[i] + sectionTotals.fin[i])));
      return out;
    },
  },
  // Cash in hand by month (added 2026-12-01). Cash comes in and goes out by hand and is entered
  // in Zoho against Petty Cash, so this follows the cash accounts on their own, including
  // money moved to and from the bank. Month-end balances are worked back from today's balance.
  cash_in_hand_monthly: {
    title: 'Cash in hand by month',
    description: 'Money into and out of cash in hand (Petty Cash and any other cash account, not Undeposited Funds) by calendar month, from June 2026, as entered in Zoho Books, with the balance at each month end worked back from today\'s balance.',
    inputs: ['cash_12m', 'bank'],
    params: ['today'],
    fn: (txns, bank, p) => {
      const today = todayOf(p);
      const months = monthsOf(today);
      const cash = txns.filter((t) => isCashInHand(t.account_type, t.account));
      const now = bank.filter((r) => isCashInHand(r.type, r.account)).reduce((s, r) => s + (Number(r.balance) || 0), 0);
      const signed = (t) => (t.out ? -t.amount : t.amount);
      const LINES = [
        { key: 'from_bank', label: 'Taken out of the bank', sign: 1, test: (t) => !t.out && t.type === 'transfer_fund' },
        { key: 'in_other', label: 'Cash received from others', sign: 1, test: (t) => !t.out && t.type !== 'transfer_fund' && t.type !== 'opening_balance' },
        { key: 'spent', label: 'Paid out in cash', sign: -1, test: (t) => t.out && t.type !== 'transfer_fund' && t.type !== 'opening_balance' },
        { key: 'to_bank', label: 'Put back into the bank', sign: -1, test: (t) => t.out && t.type === 'transfer_fund' },
      ];
      const amounts = (test) => months.map((m) => cash.filter((t) => t.date.slice(0, 7) === m.slice(0, 7) && test(t)).reduce((s, t) => s + t.amount, 0));
      const row = (o, by) => ({ ...o, months: by.map((amount, i) => ({ month: months[i], amount })), total: by.reduce((s, v) => s + v, 0) });
      const lines = LINES.map((l) => row({ key: l.key, label: l.label, sign: l.sign, kind: 'line' }, amounts(l.test)));
      const totIn = months.map((_, i) => lines[0].months[i].amount + lines[1].months[i].amount);
      const totOut = months.map((_, i) => lines[2].months[i].amount + lines[3].months[i].amount);
      // Balance at the end of month m = today's balance less everything dated after that month.
      const end = months.map((m) => {
        const last = monthEnd(m) < today ? monthEnd(m) : today;
        return now - cash.filter((t) => t.date > last).reduce((s, t) => s + signed(t), 0);
      });
      const endRow = row({ key: 'end', label: 'Cash in hand at month end', sign: 1, kind: 'net' }, end);
      endRow.total = now;
      return [
        lines[0], lines[1], row({ key: 'in', label: 'Total cash in', sign: 1, kind: 'total' }, totIn),
        lines[2], lines[3], row({ key: 'out', label: 'Total cash out', sign: -1, kind: 'total' }, totOut),
        endRow,
      ];
    },
  },
};
