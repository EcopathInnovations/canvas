import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcs } from '../src/calcs/index.js';
import { classify } from '../src/calcs/spend.js';
import { mondayOf, cashWindowStart, fyStart, istToday, addDays, monthStart, monthEnd } from '../src/lib/dates.js';

// Made-up transactions only. 2026-01-07 is a Wednesday.
const T = (o) => ({ txn_id: 'x', date: '2026-01-07', account_id: 'a1', account: 'Main Bank', type: 'expense', type_label: 'Expense', status: 'categorized', out: true, amount: 100, offset: 'Site Expenses', payee: '', description: '', ...o });

test('dates: weeks start Monday, FY starts April, IST is ahead of UTC', () => {
  assert.equal(mondayOf('2026-01-07'), '2026-01-05');
  assert.equal(mondayOf('2026-01-05'), '2026-01-05');
  assert.equal(mondayOf('2026-01-11'), '2026-01-05');
  assert.equal(cashWindowStart('2026-01-07'), '2025-11-01'); // 3 months reach further than 8 weeks
  assert.equal(cashWindowStart('2026-01-31'), '2025-11-01');
  assert.equal(monthStart('2026-01-07', -2), '2025-11-01');
  assert.equal(monthEnd('2024-02-10'), '2024-02-29');
  assert.equal(fyStart('2026-03-31'), '2025-04-01');
  assert.equal(fyStart('2026-04-01'), '2026-04-01');
  assert.equal(istToday(new Date('2026-01-07T20:00:00Z')), '2026-01-08');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('classify: transfers, loans and refunds are not spending; money in is ignored', () => {
  assert.equal(classify(T({ type: 'transfer_fund' })).counted, false);
  assert.equal(classify(T({ type: 'loan_payment' })).counted, false);
  assert.equal(classify(T({ type: 'payment_refund' })).counted, false);
  assert.equal(classify(T({ out: false, type: 'customer_payment' })), null);
});

test('classify: salaries are payroll top-ups and salary accounts only', () => {
  assert.deepEqual(
    [classify(T({ account: 'Zoho Payroll - Bank Account', type: 'transfer_fund', out: false })).salary],
    [true],
  );
  assert.equal(classify(T({ account: 'Zoho Payroll - Bank Account', type: 'wage_payment' })), null);
  assert.equal(classify(T({ offset: 'Director Remuneration(Founder A)' })).salary, true);
  assert.equal(classify(T({ offset: 'Salaries and Employee Wages' })).salary, true);
  assert.equal(classify(T({ offset: 'Reimbursement Payable (Someone)' })).category, 'Staff reimbursements');
  assert.equal(classify(T({ offset: 'Bike EMI Reimbursement' })).salary, false);
  assert.equal(classify(T({ offset: 'GST Payable' })).category, 'Taxes and statutory dues');
});

test('classify: vendor payments split into bills and advances', () => {
  const vpay = new Map([['p1', { vendor: 'Acme', bills: 'B-1' }], ['p2', { vendor: 'Beta', bills: '' }]]);
  assert.equal(classify(T({ type: 'vendor_payment', txn_id: 'p1' }), vpay).category, 'Vendor payments against bills');
  assert.equal(classify(T({ type: 'vendor_payment', txn_id: 'p2' }), vpay).category, 'Vendor advances');
});

test('spend_periods weekly: Monday to today, compared with the same days last week', () => {
  const txns = [
    T({ date: '2026-01-07', amount: 10 }),
    T({ date: '2026-01-06', amount: 20 }),
    T({ date: '2026-01-05', amount: 40, offset: 'Salaries and Employee Wages' }),
    T({ date: '2026-01-04', amount: 80 }), // Sunday, last week
    T({ date: '2025-12-30', amount: 160 }), // last Tuesday
    T({ date: '2026-01-07', amount: 999, type: 'transfer_fund' }),
  ];
  const rows = calcs.spend_periods.fn(txns, [], { today: '2026-01-07' });
  assert.equal(rows.length, 8);
  const [wk, last] = rows;
  assert.deepEqual([wk.from, wk.to, wk.current, wk.total, wk.salary, wk.non_salary, wk.n], ['2026-01-05', '2026-01-07', true, 70, 40, 30, 3]);
  assert.deepEqual([wk.prev_from, wk.prev_to, wk.prev_total], ['2025-12-29', '2025-12-31', 160]);
  assert.deepEqual([last.from, last.to, last.current, last.total], ['2025-12-29', '2026-01-04', false, 240]);
});

test('spend_periods monthly: 1st to today vs same days last month; full months otherwise', () => {
  const txns = [
    T({ date: '2026-03-30', amount: 1 }),
    T({ date: '2026-03-31', amount: 2 }),
    T({ date: '2026-02-28', amount: 4 }),
    T({ date: '2026-02-01', amount: 8 }),
    T({ date: '2026-01-31', amount: 16 }),
  ];
  const rows = calcs.spend_periods.fn(txns, [], { today: '2026-03-31', view: 'monthly' });
  assert.equal(rows.length, 3);
  const [mar, feb, jan] = rows;
  assert.deepEqual([mar.from, mar.to, mar.current, mar.total], ['2026-03-01', '2026-03-31', true, 3]);
  assert.deepEqual([mar.prev_from, mar.prev_to, mar.prev_total], ['2026-02-01', '2026-02-28', 12]); // cut at Feb's end
  assert.deepEqual([feb.to, feb.current, feb.total, feb.prev_total], ['2026-02-28', false, 12, 16]);
  assert.equal(jan.total, 16);
});

test('spend_by_cat: leaves out salaries, buckets by day or by Monday week', () => {
  const txns = [
    T({ date: '2026-01-07', amount: 10, offset: 'Fuel' }),
    T({ date: '2026-01-01', amount: 5, offset: 'Fuel' }), // 7th day back, in the daily window
    T({ date: '2025-12-31', amount: 7, offset: 'Fuel' }), // outside the daily window
    T({ date: '2026-01-07', amount: 50, offset: 'Salaries and Employee Wages' }),
  ];
  const daily = calcs.spend_by_cat.fn(txns, [], { today: '2026-01-07' });
  assert.equal(daily.length, 1);
  assert.equal(daily[0].total, 15);
  assert.equal(daily[0].periods.length, 7);
  const weekly = calcs.spend_by_cat.fn(txns, [], { today: '2026-01-07', view: 'weekly' });
  assert.equal(weekly[0].total, 22);
  assert.equal(weekly[0].periods.length, 8);
  assert.equal(weekly[0].periods[7].from, '2026-01-05');
  assert.equal(weekly[0].periods[6].amount, 12);
});

test('project_summary: untagged row makes columns add up', () => {
  const projects = [{ project_id: '1', project: 'Road A', customer_id: 'c1', customer: 'Client A', status: 'active', contract_value: 1000, income: 300, cogs: 50, expense: 20 }];
  const invoices = [
    { project: 'Road A', status: 'sent', date: '2026-05-01', total: 300, balance: 100 },
    { project: 'Road A', status: 'paid', date: '2026-02-01', total: 999, balance: 0 }, // last FY
    { project: '', status: 'sent', date: '2026-06-01', total: 200, balance: 200 },
    { project: 'Road A', status: 'draft', date: '2026-06-01', total: 999, balance: 999 },
  ];
  const pnl = [
    { key: 'operating_income', amount: 500 },
    { key: 'cost_of_goods_sold', amount: 100 },
    { key: 'operating_expense', amount: 200 },
    { key: 'non_operating_expense', amount: 0 },
  ];
  const rows = calcs.project_summary.fn(projects, invoices, pnl, { today: '2026-11-30' });
  assert.deepEqual(rows.map((r) => [r.project, r.invoiced, r.receivable, r.costs]), [
    ['Road A', 300, 100, 70],
    ['Not tagged to a project', 200, 200, 230],
  ]);
});

test('top_receivables and top_payables keep the five largest', () => {
  const c = [1, 9, 3, 7, 5, 0, 8].map((v, i) => ({ id: String(i), name: 'C' + i, receivable: v, payable: v }));
  assert.deepEqual(calcs.top_receivables.fn(c).map((r) => r.receivable), [9, 8, 7, 5, 3]);
  assert.deepEqual(calcs.top_payables.fn(c).map((r) => r.payable), [9, 8, 7, 5, 3]);
});

test('spend_periods daily: last 30 days, newest first, each compared with the day before', () => {
  const txns = [T({ date: '2026-01-07', amount: 10 }), T({ date: '2026-01-06', amount: 25 }), T({ date: '2026-01-06', amount: 5, offset: 'Salaries and Employee Wages' })];
  const rows = calcs.spend_periods.fn(txns, [], { today: '2026-01-07', view: 'daily' });
  assert.equal(rows.length, 30);
  assert.deepEqual([rows[0].from, rows[0].to, rows[0].current, rows[0].total, rows[0].prev_total], ['2026-01-07', '2026-01-07', true, 10, 30]);
  assert.deepEqual([rows[1].from, rows[1].current, rows[1].total, rows[1].salary], ['2026-01-06', false, 30, 5]);
});
