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

test('cash_in_bank: HDFC overdraft, Yes Bank current, share capital and cash in hand, total net of the overdraft', () => {
  const bank = [
    { account: 'HDFC_OD{0000}', account_id: '1', type: 'bank', balance: -300 },
    { account: 'Yes Bank_Curr_Ac{0000}', account_id: '2', type: 'bank', balance: 500 },
    { account: 'Some Share Capital Account', account_id: '3', type: 'bank', balance: 100 },
    { account: 'Petty Cash', account_id: '4', type: 'cash', balance: 50 },
    { account: 'Undeposited Funds', account_id: '5', type: 'cash', balance: 70 }, // not cash in hand
  ];
  const rows = calcs.cash_in_bank.fn(bank);
  assert.deepEqual(rows.map((r) => [r.key, r.balance, r.found]), [['hdfc_od', -300, true], ['yes_current', 500, true], ['share_capital', 100, true], ['cash_in_hand', 50, true], ['total', 350, true]]);
  const partial = calcs.cash_in_bank.fn(bank.slice(1));
  assert.equal(partial[0].found, false);
  assert.equal(partial[4].found, false);
});
