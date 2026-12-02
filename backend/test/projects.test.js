import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcs } from '../src/calcs/index.js';
import { monthsBefore } from '../src/calcs/projects.js';

// Made-up projects and invoices only.
const P = (o) => ({ project_id: 'p1', project: 'Road A', customer_id: 'c1', customer: 'Client One', contract_value: 1000, ...o });
const I = (o) => ({ invoice_id: 'i', customer_id: 'c1', customer: 'Client One', project: '', date: '2026-11-01', due_date: '2026-11-15', status: 'sent', total: 100, balance: 0, ...o });

test('monthsBefore clamps to the month end', () => {
  assert.equal(monthsBefore('2026-12-31', 4), '2026-08-31');
  assert.equal(monthsBefore('2026-06-30', 4), '2026-02-28');
});

test('ongoing_projects: billed in last 4 months, top 5 by recent billing, untagged counted by client', () => {
  const projects = [P({ contract_value: 2000 }), P({ project_id: 'p2', project: 'Road B', customer_id: 'c2', customer: 'Client Two' }), P({ project_id: 'p3', project: 'Old', customer_id: 'c3' }), P({ project_id: 'p4', project: 'Two-a', customer_id: 'c4' }), P({ project_id: 'p5', project: 'Two-b', customer_id: 'c4' })];
  const invoices = [
    I({ project: 'Road A', total: 300, balance: 100 }), // overdue (due 15 Nov)
    I({ total: 200, date: '2026-05-01', due_date: '2026-05-15' }), // untagged, old, still counts to billed
    I({ total: 999, status: 'draft' }),
    I({ customer_id: 'c2', customer: 'Client Two', total: 500, due_date: '2026-12-30', balance: 500 }), // untagged → Road B, not due
    I({ customer_id: 'c3', total: 50, date: '2026-07-01' }), // Old: nothing in 4 months
    I({ customer_id: 'c4', customer: 'Client Four', total: 80, balance: 80, due_date: '2026-12-30' }), // client has two projects → shown as client; unpaid so still ongoing
  ];
  const payments = [{ customer_id: 'c1', amount: 450 }, { customer_id: 'c2', amount: 700 }]; // c2 paid an advance
  const customers = [{ id: 'c2', credits: 200 }];
  invoices.push(I({ customer_id: 'c2', customer: 'Client Two', total: 40, balance: 40, status: 'approved', due_date: '2026-11-02' })); // not sent: not overdue
  const rows = calcs.ongoing_projects.fn(projects, invoices, payments, customers, [], { today: '2026-12-01' });
  assert.deepEqual(rows.map((r) => r.project), ['Road B', 'Road A', 'Client Four']);
  const a = rows[1];
  assert.deepEqual([a.billed, a.received, a.received_from, a.done, a.overdue, a.overdue_n, a.untagged_n, a.invoices], [500, 450, 'payments', 0.25, 100, 1, 1, 2]);
  assert.deepEqual([rows[0].billed, rows[0].overdue, rows[0].received, rows[0].client_credit], [540, 0, 700, 200]);
  assert.deepEqual([rows[2].has_project, rows[2].value, rows[2].done], [false, null, null]);
  // Client Four has two projects, so its untagged invoice is shown under the client, which covers all its payments.
  assert.equal(rows[2].received_from, 'payments');
});

test('ongoing_projects: a project of a client with several projects counts only payments applied to its invoices', () => {
  const projects = [P({ project_id: 'p4', project: 'Two-a', customer_id: 'c4' }), P({ project_id: 'p5', project: 'Two-b', customer_id: 'c4' })];
  const invoices = [I({ customer_id: 'c4', project: 'Two-a', total: 300, balance: 120 })];
  const [r] = calcs.ongoing_projects.fn(projects, invoices, [{ customer_id: 'c4', amount: 999 }], [], [], { today: '2026-12-01' });
  assert.deepEqual([r.project, r.received, r.received_from], ['Two-a', 180, 'invoices']);
});

test('ongoing_projects: leaves out work that is fully billed and fully paid', () => {
  const projects = [P({ contract_value: 300 })]; // Road A for c1, fully billed
  const invoices = [
    I({ project: 'Road A', total: 300 }), // paid
    I({ customer_id: 'c5', customer: 'Done Client', total: 90 }), // no project, paid, nothing open
    I({ customer_id: 'c6', customer: 'PO Client', total: 50 }), // paid, but its sales order is not fully invoiced
    I({ customer_id: 'c7', customer: 'Owing Client', total: 40, balance: 10, due_date: '2026-12-30' }), // still to collect
    I({ customer_id: 'c8', customer: 'Advance Client', total: 1000, balance: 1000, status: 'pending_approval' }), // paid 985 ahead, 1.5% TDS
  ];
  const sorders = [
    { customer_id: 'c6', status: 'open', total: 200, invoiced: 50 },
    { customer_id: 'c5', status: 'closed', total: 90, invoiced: 90 },
    { customer_id: 'c5', status: 'draft', total: 500, invoiced: 0 }, // drafts don't count
  ];
  const rows = calcs.ongoing_projects.fn(projects, invoices, [{ customer_id: 'c8', amount: 985 }], [{ id: 'c8', credits: 985 }], sorders, { today: '2026-12-01' });
  assert.deepEqual(rows.map((r) => r.project), ['PO Client', 'Owing Client']);
  assert.equal(rows[0].to_invoice, 150);
  assert.equal(rows[0].left_out, 'Road A, Done Client, Advance Client');
});
