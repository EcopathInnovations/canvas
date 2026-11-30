// Cash paid out (KAN-4 / KAN-5). Definitions agreed with the founders on 2026-11-30:
// - "Expenses" means cash actually paid out of ECOPATH's bank, cash and card accounts on that
//   date, not costs booked. Vendor advances count when paid, even before a bill exists.
// - Moving money between ECOPATH's own accounts is not spending.
// - Salaries are fixed monthly salaries only, founders included. Everything else paid to
//   staff (reimbursements, allowances, EMIs, site advances) is an expense.
// - Weeks run Monday to Sunday, India time. "This week" is Monday to today; "this month" is
//   the 1st to today (monthly view added 2026-11-30 at the founders' request).
import { istToday, addDays, mondayOf, monthStart, monthEnd, cashWindowStart, WEEKS_BACK, MONTHS_BACK } from '../lib/dates.js';

const DAYS_BACK = 30;

const lc = (s) => String(s || '').toLowerCase();

// Accounts that only pass salaries through (Zoho Payroll's clearing account). Money arriving
// in them is salary paid out; what leaves them is the same money again, so it is ignored.
export const isPayrollAccount = (name) => /payroll/i.test(name || '');

// Cash in hand: Zoho's cash-type accounts (Petty Cash and any other cash box), but not
// Undeposited Funds, which holds received cheques and payments waiting to be banked.
export const isCashInHand = (type, name) => type === 'cash' && !/undeposited/i.test(name || '');

// Expense accounts that are fixed monthly salary.
export const isSalaryAccount = (name) => /salar|director remuneration|^wages?\b/i.test(name || '');

// Money out that is not spending.
const NOT_SPEND = {
  transfer_fund: 'Transfers between ECOPATH accounts',
  loan_payment: 'Loans given or repaid',
  loan_repayment: 'Loans given or repaid',
  owner_drawings: 'Owner drawings',
  payment_refund: 'Refunds to clients',
  credit_note_refund: 'Refunds to clients',
  card_payment: 'Card bill payments',
};

// Category for an expense line, from the account it was booked to.
const expenseCategory = (offset) => {
  if (!offset) return 'Not yet categorised in Zoho';
  if (/reimbursement payable/i.test(offset)) return 'Staff reimbursements';
  if (/(tds|gst|tax).*payable|payable.*tax/i.test(offset)) return 'Taxes and statutory dues';
  return offset;
};

// Turns one bank transaction into { counted, salary, category, detail } or null if it is
// money coming in. vpay maps vendor payment id → vendor payment row (for vendor and bills).
export function classify(t, vpay = new Map()) {
  if (isPayrollAccount(t.account)) {
    if (!t.out && t.type === 'transfer_fund') return { counted: true, salary: true, category: 'Salaries', detail: t.description };
    return null;
  }
  if (!t.out) return null;
  if (NOT_SPEND[t.type]) return { counted: false, salary: false, category: NOT_SPEND[t.type], detail: t.description };
  if (lc(t.status) === 'uncategorized') return { counted: true, salary: false, category: 'Not yet categorised in Zoho', detail: t.description };
  if (t.type === 'vendor_payment') {
    const p = vpay.get(t.txn_id);
    const vendor = p?.vendor || t.payee || '';
    const advance = p ? !p.bills : false;
    return { counted: true, salary: false, category: advance ? 'Vendor advances' : 'Vendor payments against bills', detail: vendor, vendor_id: p?.vendor_id || '' };
  }
  if (t.type === 'wage_payment') return { counted: true, salary: true, category: 'Salaries', detail: t.description };
  if (t.type === 'expense') {
    if (isSalaryAccount(t.offset)) return { counted: true, salary: true, category: 'Salaries', detail: t.offset };
    return { counted: true, salary: false, category: expenseCategory(t.offset), detail: t.description };
  }
  return { counted: true, salary: false, category: t.type_label || 'Other payments', detail: t.description };
}

const classified = (txns, vpayments) => {
  const vpay = new Map(vpayments.map((p) => [String(p.payment_id), p]));
  return txns
    .map((t) => ({ t, c: classify(t, vpay) }))
    .filter((x) => x.c)
    .map(({ t, c }) => ({ ...t, ...c }));
};

const sum = (rows) => rows.reduce((s, r) => s + r.amount, 0);
const inRange = (from, to) => (r) => r.date >= from && r.date <= to;
const todayOf = (p) => (p && /^\d{4}-\d{2}-\d{2}$/.test(p.today || '') ? p.today : istToday());

export const spendCalcs = {
  spend_detail: {
    title: 'Cash paid out, by transaction',
    description: 'Each payment out of a bank, cash or card account with the spending category it counts under. Transfers between ECOPATH accounts, loans and refunds are listed but not counted.',
    inputs: ['cash_out', 'vpayments'],
    fn: (txns, vpayments) => classified(txns, vpayments).sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount),
  },
  spend_periods: {
    title: 'Cash paid out, by day, week or month',
    description: 'All cash paid out of ECOPATH\'s bank, cash and card accounts, India time. Daily: last 30 days. Weekly: Monday to Sunday, last 8 weeks. Monthly: calendar months, last 3. The current period runs to today and is compared with the same days of the period before. Salaries are fixed monthly salaries. Paid in cash is the part paid from cash in hand (Petty Cash).',
    inputs: ['cash_out', 'vpayments'],
    params: ['today', 'view'],
    // Newest period first.
    fn: (txns, vpayments, p) => {
      const today = todayOf(p);
      const monthly = p?.view === 'monthly';
      const windowStart = cashWindowStart(today);
      const spent = classified(txns, vpayments).filter((r) => r.counted);
      const totals = (from, to) => {
        const rows = spent.filter(inRange(from, to));
        const salary = sum(rows.filter((r) => r.salary));
        const cash = sum(rows.filter((r) => isCashInHand(r.account_type, r.account)));
        return { total: sum(rows), salary, non_salary: sum(rows) - salary, cash, n: rows.length };
      };
      const daily = p?.view === 'daily';
      const spans = daily
        ? // Daily (added 2026-12-01): the last 30 days, each compared with the day before.
          Array.from({ length: DAYS_BACK }, (_, i) => {
            const from = addDays(today, -i);
            return { from, end: from, prev: [addDays(from, -1), addDays(from, -1)] };
          })
        : monthly
        ? Array.from({ length: MONTHS_BACK }, (_, i) => {
            const from = monthStart(today, -i);
            const end = monthEnd(from);
            // This month: the same days of the month before, cut at that month's last day.
            // A finished month: the whole month before.
            const pFrom = monthStart(from, -1);
            const sameDay = addDays(pFrom, Math.round((Date.parse(today) - Date.parse(from)) / 864e5));
            const pTo = end > today && sameDay < monthEnd(pFrom) ? sameDay : monthEnd(pFrom);
            return { from, end, prev: [pFrom, pTo] };
          })
        : Array.from({ length: WEEKS_BACK }, (_, i) => {
            const from = addDays(mondayOf(today), -7 * i);
            const end = addDays(from, 6);
            return { from, end, prev: [addDays(from, -7), addDays(end > today ? today : end, -7)] };
          });
      const latest = txns.reduce((m, t) => (t.date > m ? t.date : m), '');
      return spans.map(({ from, end, prev }) => {
        const to = end > today ? today : end;
        const before = prev[0] >= windowStart ? { prev_from: prev[0], prev_to: prev[1], prev_total: totals(prev[0], prev[1]).total } : { prev_from: '', prev_to: '', prev_total: null };
        return { key: from, from, to, current: end >= today, ...totals(from, to), ...before, latest_entry: latest };
      });
    },
  },
  spend_by_cat: {
    title: 'Non-salary cash paid out by category',
    description: 'Cash paid out excluding salaries, by category: the expense account for expenses, and vendor payments split into payments against bills and advances. Daily: last 7 days. Weekly: last 8 Monday-to-Sunday weeks.',
    inputs: ['cash_out', 'vpayments'],
    params: ['today', 'view'],
    // Long format: one row per category and period, plus a total row per category.
    fn: (txns, vpayments, p) => {
      const today = todayOf(p);
      const weekly = p?.view === 'weekly';
      const periods = weekly
        ? Array.from({ length: WEEKS_BACK }, (_, i) => {
            const from = addDays(mondayOf(today), -7 * (WEEKS_BACK - 1 - i));
            return { key: from, from, to: addDays(from, 6) };
          })
        : Array.from({ length: 7 }, (_, i) => {
            const d = addDays(today, i - 6);
            return { key: d, from: d, to: d };
          });
      const spent = classified(txns, vpayments).filter((r) => r.counted && !r.salary);
      const cats = new Map();
      for (const r of spent) {
        const per = periods.find((x) => r.date >= x.from && r.date <= x.to);
        if (!per) continue;
        const c = cats.get(r.category) || { category: r.category, total: 0, by: {} };
        c.total += r.amount;
        c.by[per.key] = (c.by[per.key] || 0) + r.amount;
        cats.set(r.category, c);
      }
      return [...cats.values()]
        .sort((a, b) => b.total - a.total)
        .map((c) => ({ category: c.category, total: c.total, periods: periods.map((x) => ({ key: x.key, from: x.from, to: x.to, amount: c.by[x.key] || 0 })) }));
    },
  },
  top_receivables: {
    title: 'Top 5 clients by amount owed',
    description: 'The five clients with the largest balance owed to ECOPATH on their Zoho ledger.',
    inputs: ['customers'],
    fn: (customers) => customers.filter((c) => c.receivable > 0).sort((a, b) => b.receivable - a.receivable).slice(0, 5),
  },
  top_payables: {
    title: 'Top 5 vendors by amount owed',
    description: 'The five vendors ECOPATH owes most on their Zoho ledger.',
    inputs: ['vendors'],
    fn: (vendors) => vendors.filter((v) => v.payable > 0).sort((a, b) => b.payable - a.payable).slice(0, 5),
  },
};
