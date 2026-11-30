import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/loaders/index.js';

const node = (node_name, name, totals, accounts = []) => ({ node_name, name, values: totals.map((t) => ({ total: t, total_sub_account: t })), accounts });

test('pnlYtd flattens the tree with sections and depth', () => {
  const body = { profit_and_loss: { accounts: [node('operating_income', 'Operating Income', [100], [{ account_id: 7, name: 'Sales', values: [{ total: 100 }] }]), node('net_profit_loss', 'Net Profit/Loss', [-20])] } };
  const rows = L.pnlYtd(body);
  assert.deepEqual(rows.map((r) => [r.key, r.section, r.line, r.depth, r.amount]), [
    ['operating_income', 'operating_income', 'Operating Income', 0, 100],
    ['', 'operating_income', 'Sales', 1, 100],
    ['net_profit_loss', 'net_profit_loss', 'Net Profit/Loss', 0, -20],
  ]);
});

test('pnlMonthly sorts months oldest first whatever order Zoho returns', () => {
  const body = {
    page_context: { date_range: [
      { date_range_label: 'Mar 2026', from_date: '2026-03-01' },
      { date_range_label: 'Feb 2026', from_date: '2026-02-01' },
      { date_range_label: 'Jan 2026', from_date: '2026-01-01' },
    ] },
    profit_and_loss: { accounts: [node('operating_income', 'Income', [30, 20, 10]), node('net_profit_loss', 'Net', [3, 2, 1])] },
  };
  assert.deepEqual(L.pnlMonthly(body).map((r) => [r.month, r.income, r.net]), [['Jan 2026', 10, 1], ['Feb 2026', 20, 2], ['Mar 2026', 30, 3]]);
});

test('pnlMonthly drops leading empty months', () => {
  const body = {
    page_context: { date_range: [{ date_range_label: 'A', from_date: '2026-01-01' }, { date_range_label: 'B', from_date: '2026-02-01' }] },
    profit_and_loss: { accounts: [node('operating_income', 'Income', [0, 5])] },
  };
  assert.deepEqual(L.pnlMonthly(body).map((r) => r.month), ['B']);
});

test('contact prefers base-currency amounts', () => {
  const r = L.contact({ contact_id: 1, contact_name: 'Acme', outstanding_receivable_amount: 5, outstanding_receivable_amount_bcy: 400 });
  assert.equal(r.receivable, 400);
  assert.equal(r.id, '1');
});

test('detail loaders repeat the header and fall back to line 0', () => {
  const rows = L.invDetail({ invoice: { invoice_number: 'INV-1', total: 10, line_items: [{ name: 'Item', quantity: 2, rate: 5, item_total: 10 }] } });
  assert.equal(rows[0].number, 'INV-1');
  assert.equal(rows[0].line, 1);
  assert.deepEqual(L.invDetail({ invoice: { invoice_number: 'INV-2' } }).map((r) => r.line), [0]);
  assert.throws(() => L.invDetail({ message: 'not found' }), /not found/);
});

test('projects reads columns after the total column', () => {
  const report = {
    page_context: { compare_entities: [{ values: [{ id: '11' }, { id: '22' }] }] },
    project_profitability_summary: { accounts: [node('income', 'Income', [30, 10, 20])] },
  };
  const rows = L.projects([{ project_id: 22, project_name: 'B' }, { project_id: 11, project_name: 'A' }, { project_id: 33, project_name: 'C' }], report);
  assert.deepEqual(rows.map((r) => [r.project, r.income]), [['B', 20], ['A', 10], ['C', 0]]);
});
