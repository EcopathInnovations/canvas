import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcs } from '../src/calcs/index.js';

// Made-up transactions only.
const T = (o) => ({ txn_id: 'x', date: '2027-03-10', account_id: 'a1', account: 'Main Bank', type: 'expense', type_label: 'Expense', status: 'categorized', out: true, amount: 100, offset: 'Site Expenses', payee: '', description: '', ...o });

test('monthly_report: groups cash in and out by month, leaves out transfers and opening balances', () => {
  const vpay = [{ payment_id: 'v1', vendor: 'Acme', bills: 'B-1' }];
  const txns = [
    T({ out: false, type: 'customer_payment', amount: 1000 }),
    T({ out: false, type: 'transfer_fund', amount: 5000 }), // between own accounts
    T({ out: false, type: 'opening_balance', amount: 7000 }),
    T({ out: false, type: 'expense_refund', amount: 10 }),
    T({ account: 'Zoho Payroll - Bank Account', out: false, type: 'transfer_fund', amount: 300 }), // salary
    T({ offset: 'Reimbursement Payable (Someone)', amount: 40 }),
    T({ type: 'vendor_payment', txn_id: 'v1', amount: 200 }),
    T({ offset: 'Fuel', amount: 50 }),
    T({ type: 'transfer_fund', amount: 5000 }),
    T({ type: 'loan_payment', amount: 20 }),
    T({ date: '2027-02-05', out: false, type: 'customer_payment', amount: 600 }),
    T({ date: '2026-01-05', out: false, type: 'customer_payment', amount: 9 }), // before the company started
  ];
  const rows = calcs.monthly_report.fn(txns, vpay, { today: '2027-03-20' });
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  const mar = (k) => by[k].months.find((m) => m.month === '2027-03-01').amount;
  assert.equal(by.clients.months.length, 10); // June 2026 (company start) to March 2027
  assert.equal(by.clients.months[0].month, '2026-06-01');
  assert.equal(mar('clients'), 1000);
  assert.equal(by.clients.total, 1600);
  assert.equal(mar('other_in'), 10);
  assert.equal(mar('total_in'), 1010);
  assert.equal(mar('salary'), 300);
  assert.equal(mar('reimb'), 40);
  assert.equal(mar('vendor'), 200);
  assert.equal(mar('other_exp'), 50);
  assert.equal(mar('total_out'), 590);
  assert.equal(mar('net_operating'), 420);
  assert.equal(mar('other_out'), 20);
  assert.equal(mar('net_all'), 400);
});

test('cash_in_hand_monthly: cash in and out of Petty Cash, month-end balance worked back from today', () => {
  const C = (o) => T({ account: 'Petty Cash', account_type: 'cash', ...o });
  const txns = [
    C({ date: '2026-07-02', out: false, type: 'transfer_fund', amount: 1000 }), // from the bank
    C({ date: '2026-07-05', out: false, type: 'deposit', amount: 300 }), // cash from elsewhere
    C({ date: '2026-07-20', type: 'vendor_payment', amount: 400 }), // spent
    C({ date: '2026-08-03', type: 'expense', amount: 100 }),
    C({ date: '2026-08-10', type: 'transfer_fund', amount: 200 }), // back to the bank
    T({ date: '2026-07-20', amount: 999 }), // bank account: ignored
    T({ date: '2026-07-20', account: 'Undeposited Funds', account_type: 'cash', out: false, type: 'customer_payment', amount: 50 }), // not cash in hand
  ];
  const bank = [{ account: 'Petty Cash', type: 'cash', balance: 600 }, { account: 'Undeposited Funds', type: 'cash', balance: 50 }];
  const rows = calcs.cash_in_hand_monthly.fn(txns, bank, { today: '2026-08-15' });
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  const jul = (k) => by[k].months.find((m) => m.month === '2026-07-01').amount;
  const aug = (k) => by[k].months.find((m) => m.month === '2026-08-01').amount;
  assert.deepEqual([jul('from_bank'), jul('in_other'), jul('in'), jul('spent'), jul('out')], [1000, 300, 1300, 400, 400]);
  assert.deepEqual([aug('spent'), aug('to_bank'), aug('out')], [100, 200, 300]);
  assert.equal(aug('end'), 600); // today's balance
  assert.equal(jul('end'), 900); // 600 + 100 + 200 spent or banked in August
  assert.equal(by.end.months[0].month, '2026-06-01');
  assert.equal(by.end.months[0].amount, 0);
});
