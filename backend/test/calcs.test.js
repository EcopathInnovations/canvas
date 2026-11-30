import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcs } from '../src/calcs/index.js';
import { nameMatches } from '../src/calcs/match.js';

test('kpi_burn averages the last three complete months', () => {
  const months = [-50, -10, -20, -30, -999].map((net, i) => ({ month: 'M' + i, net }));
  const [r] = calcs.kpi_burn.fn(months, [{ balance: 120, type: 'bank' }]);
  assert.equal(r.burn, 20);
  assert.equal(r.cover, 6);
});

test('kpi_po leaves out draft, cancelled, billed and closed', () => {
  const pos = ['open', 'Draft', 'cancelled', 'billed', 'closed', 'partially_billed'].map((status) => ({ status, total: 10 }));
  assert.deepEqual(calcs.kpi_po.fn(pos), [{ open_po: 20, open_po_n: 2, draft_n: 1 }]);
});

test('client_summary skips draft/void and matches POs by name', () => {
  const rows = calcs.client_summary.fn(
    [{ id: '1', name: 'Acme Roads Pvt Ltd', receivable: 50, credits: 0 }, { id: '2', name: 'Idle Co', receivable: 0, credits: 0 }],
    [{ customer_id: '1', status: 'declined', total: 999 }, { customer_id: '1', status: 'sent', total: 300 }],
    [{ customer_id: '1', status: 'draft', total: 999 }, { customer_id: '1', status: 'confirmed', total: 200 }],
    [{ customer_id: '1', status: 'void', total: 999 }, { customer_id: '1', status: 'sent', total: 100 }],
    [{ customer_id: '1', amount: 50 }],
    [{ customer_id: '1', total: 5 }],
    [{ customer: 'ACME ROADS', status: 'open', total: 40 }, { customer: 'Acme Roads', status: 'cancelled', total: 999 }],
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(
    { quoted: rows[0].quoted, ordered: rows[0].ordered, invoiced: rows[0].invoiced, received: rows[0].received, outstanding: rows[0].outstanding, expenses: rows[0].expenses, po_value: rows[0].po_value, n_po: rows[0].n_po },
    { quoted: 300, ordered: 200, invoiced: 100, received: 50, outstanding: 50, expenses: 5, po_value: 40, n_po: 1 },
  );
});

test('client_ledger runs a balance by date', () => {
  const rows = calcs.client_ledger.fn(
    [{ customer_id: '1', number: 'I2', date: '2026-02-01', status: 'sent', total: 100 }, { customer_id: '1', number: 'I1', date: '2026-01-01', status: 'paid', total: 50 }],
    [{ customer_id: '1', number: 'P1', date: '2026-01-15', amount: 50 }],
    { client: '1' },
  );
  assert.deepEqual(rows.map((r) => [r.ref, r.balance]), [['I1', 50], ['P1', 0], ['I2', 100]]);
  assert.deepEqual(calcs.client_ledger.fn([], [], {}), []);
});

test('nameMatches ignores case and punctuation, rejects very short text', () => {
  assert.ok(nameMatches('Acme Roads Pvt. Ltd.', 'acme roads'));
  assert.ok(!nameMatches('Acme Roads', 'AC'));
  assert.ok(!nameMatches('Acme Roads', 'Beta Infra'));
});
