// Business definitions, ported unchanged from reference/v1/files/calcs.js.
// These were agreed with the founders: do not change what a number means without saying so.
import { nameMatches } from './match.js';
import { spendCalcs, isCashInHand } from './spend.js';
import { cashflowCalcs } from './cashflow.js';
import { projectCalcs } from './projects.js';
import { istToday, fyStart } from '../lib/dates.js';

const lc = (s) => String(s || '').toLowerCase();
const top = (pnl, k) => {
  const r = pnl.find((x) => x.key === k);
  return r ? Number(r.amount) || 0 : 0;
};

export const calcs = {
  kpi_pl: {
    title: 'Headline P&L figures',
    description: 'Top-level totals from the FY Profit and Loss.',
    inputs: ['pnl_ytd'],
    fn: (pnl) => {
      const revenue = top(pnl, 'operating_income');
      const gross = top(pnl, 'gross_profit');
      const net = top(pnl, 'net_profit_loss');
      return [{ revenue, gross, gross_margin: revenue ? gross / revenue : null, net, net_abs: Math.abs(net), other_income: top(pnl, 'non_operating_income') }];
    },
  },
  kpi_cash: {
    title: 'Net cash and bank',
    description: 'Sum of all active bank, FD, cash and payroll account balances, with overdrafts as negatives.',
    inputs: ['bank'],
    fn: (bank) => {
      const cash = bank.reduce((s, r) => s + (Number(r.balance) || 0), 0);
      const od = bank.filter((r) => Number(r.balance) < 0 && r.type === 'bank').reduce((s, r) => s + Number(r.balance), 0);
      const in_hand = bank.filter((r) => isCashInHand(r.type, r.account)).reduce((s, r) => s + (Number(r.balance) || 0), 0);
      return [{ cash, od, in_hand }];
    },
  },
  // Overview headline, asked for by the founders on 2026-11-30: the three accounts the company
  // runs on, matched by name. A missing account is still listed so it can't silently drop out.
  cash_in_bank: {
    title: 'Cash in the bank and in hand',
    description: 'Balances of the HDFC overdraft account, the Yes Bank current account, the share capital account and cash in hand (Petty Cash and any other cash account, not Undeposited Funds), as booked in Zoho Books. The overdraft shows as a negative balance when drawn; the total is net of it.',
    inputs: ['bank'],
    fn: (bank) => {
      const wanted = [
        { key: 'hdfc_od', label: 'HDFC overdraft', re: /hdfc.*\bod\b|hdfc_od/i },
        { key: 'yes_current', label: 'Yes Bank current account', re: /yes\s*bank.*curr/i },
        { key: 'share_capital', label: 'Share capital account', re: /share\s*capital/i },
      ];
      const rows = wanted.map((w) => {
        const a = bank.find((r) => w.re.test(r.account || ''));
        return a
          ? { key: w.key, label: w.label, account: a.account, account_id: a.account_id, balance: Number(a.balance) || 0, found: true }
          : { key: w.key, label: w.label, account: '', account_id: '', balance: 0, found: false };
      });
      // Cash in hand (added 2026-12-01): every cash-type account except Undeposited Funds.
      const cashBoxes = bank.filter((r) => isCashInHand(r.type, r.account));
      rows.push({ key: 'cash_in_hand', label: 'Cash in hand', account: cashBoxes.map((r) => r.account).join(', '), account_id: '', balance: cashBoxes.reduce((s, r) => s + (Number(r.balance) || 0), 0), found: cashBoxes.length > 0 });
      const total = rows.reduce((s, r) => s + r.balance, 0);
      return rows.concat([{ key: 'total', label: 'Total', account: '', account_id: '', balance: total, found: rows.every((r) => r.found) }]);
    },
  },
  kpi_burn: {
    title: 'Monthly net loss and months of cash',
    description: 'Average accrual net loss over the last three complete months, and net cash divided by it.',
    inputs: ['pnl_monthly', 'bank'],
    fn: (months, bank) => {
      // months are sorted oldest → newest by the loader; the last one is the current month.
      const full = months.slice(0, -1).slice(-3);
      const burn = full.length ? -full.reduce((s, m) => s + (Number(m.net) || 0), 0) / full.length : null;
      const cash = calcs.kpi_cash.fn(bank)[0].cash;
      return [{ burn, cover: burn && burn > 0 ? cash / burn : null }];
    },
  },
  kpi_ledger: {
    title: 'Receivables and payables',
    description: 'What clients owe ECOPATH and what ECOPATH owes vendors, summed from the Zoho ledgers.',
    inputs: ['customers', 'vendors'],
    fn: (customers, vendors) => {
      const owe = customers.filter((r) => r.receivable > 0);
      const due = vendors.filter((r) => r.payable > 0);
      return [{ ar: owe.reduce((s, r) => s + r.receivable, 0), ar_n: owe.length, ap: due.reduce((s, r) => s + r.payable, 0), ap_n: due.length }];
    },
  },
  kpi_po: {
    title: 'Open purchase orders',
    description: 'Purchase orders not yet fully billed, leaving out drafts, cancelled and closed ones.',
    inputs: ['pos'],
    fn: (pos) => {
      const open = pos.filter((r) => !['draft', 'cancelled', 'billed', 'closed'].includes(lc(r.status)));
      return [{ open_po: open.reduce((s, r) => s + r.total, 0), open_po_n: open.length, draft_n: pos.filter((r) => lc(r.status) === 'draft').length }];
    },
  },
  kpi_proj: {
    title: 'Share tagged to projects',
    description: 'Income and costs tagged to a Zoho project, as a share of the FY Profit and Loss totals.',
    inputs: ['projects', 'pnl_ytd'],
    fn: (projects, pnl) => {
      const inc = projects.reduce((s, r) => s + r.income, 0);
      const cost = projects.reduce((s, r) => s + r.cogs + r.expense, 0);
      const revenue = top(pnl, 'operating_income');
      const costs = top(pnl, 'cost_of_goods_sold') + top(pnl, 'operating_expense') + top(pnl, 'non_operating_expense');
      return [{ tagged_income: inc, tagged_cost: cost, coverage: revenue ? inc / revenue : null, cost_coverage: costs ? cost / costs : null }];
    },
  },
  monthly: {
    title: 'Income and costs by month',
    description: 'Costs are cost of goods sold plus operating and non-operating expenses.',
    inputs: ['pnl_monthly'],
    fn: (months) => months.map((m) => ({ month: m.month, income: m.income, costs: m.cogs + m.opex + m.other_expense, net: m.net })),
  },
  client_summary: {
    title: 'Client summary',
    description: 'Per client: quotes, sales orders and invoices (drafts and void left out), payments received, ledger balance, expenses booked to them, and POs whose Customer field names them.',
    inputs: ['customers', 'quotes', 'sorders', 'invoices_all', 'cpayments', 'expenses', 'pos'],
    fn: (customers, quotes, sorders, invoices, payments, expenses, pos) => {
      const by = new Map();
      const get = (id, name) => {
        id = String(id || '');
        if (!id) return null;
        if (!by.has(id)) by.set(id, { id, name, quoted: 0, ordered: 0, invoiced: 0, received: 0, outstanding: 0, credits: 0, expenses: 0, po_value: 0, n_po: 0 });
        const r = by.get(id);
        if (!r.name && name) r.name = name;
        return r;
      };
      customers.forEach((c) => { const r = get(c.id, c.name); r.outstanding = c.receivable; r.credits = c.credits; });
      quotes.filter((q) => !['declined', 'expired'].includes(q.status)).forEach((q) => { const r = get(q.customer_id, q.customer); if (r) r.quoted += q.total; });
      sorders.filter((s) => !['void', 'draft'].includes(s.status)).forEach((s) => { const r = get(s.customer_id, s.customer); if (r) r.ordered += s.total; });
      invoices.filter((i) => !['void', 'draft'].includes(i.status)).forEach((i) => { const r = get(i.customer_id, i.customer); if (r) r.invoiced += i.total; });
      payments.forEach((p) => { const r = get(p.customer_id, p.customer); if (r) r.received += p.amount; });
      expenses.forEach((e) => { const r = get(e.customer_id, e.customer); if (r) r.expenses += e.total; });
      const list = [...by.values()];
      pos.filter((p) => p.customer && lc(p.status) !== 'cancelled').forEach((p) => {
        const r = list.find((c) => nameMatches(c.name, p.customer));
        if (r) { r.po_value += p.total; r.n_po += 1; }
      });
      return list
        .filter((r) => r.quoted || r.ordered || r.invoiced || r.received || r.outstanding || r.credits || r.expenses || r.po_value)
        .sort((a, b) => b.invoiced + b.ordered - (a.invoiced + a.ordered) || b.quoted - a.quoted);
    },
  },
  client_ledger: {
    title: 'Client statement',
    description: 'Invoices (debits) and payments received (credits) for one client, by date, with a running balance. Opening balances and credit notes are not included.',
    inputs: ['invoices_all', 'cpayments'],
    params: ['client'],
    fn: (invoices, payments, { client } = {}) => {
      const id = String(client || '');
      if (!id) return [];
      const rows = invoices
        .filter((i) => i.customer_id === id && !['void', 'draft'].includes(i.status))
        .map((i) => ({ key: 'INV ' + i.number, date: i.date, type: 'Invoice', ref: i.number, debit: i.total, credit: 0 }))
        .concat(payments.filter((p) => p.customer_id === id).map((p) => ({ key: 'PAY ' + p.number, date: p.date, type: 'Payment', ref: p.number, debit: 0, credit: p.amount })));
      rows.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.type.localeCompare(b.type));
      let bal = 0;
      rows.forEach((r) => { bal += r.debit - r.credit; r.balance = bal; });
      return rows;
    },
  },
  vendor_summary: {
    title: 'Vendor summary',
    description: 'Per vendor: PO value (drafts and cancelled left out), open POs, bills (void left out), payments made and ledger balance.',
    inputs: ['vendors', 'pos', 'bills_all', 'vpayments'],
    fn: (vendors, pos, bills, payments) => {
      const by = new Map();
      const get = (id, name) => {
        id = String(id || name || '');
        if (!id) return null;
        if (!by.has(id)) by.set(id, { id, name, po_value: 0, open_po: 0, billed: 0, paid: 0, outstanding: 0 });
        const r = by.get(id);
        if (!r.name && name) r.name = name;
        return r;
      };
      vendors.forEach((v) => { get(v.id, v.name).outstanding = v.payable; });
      pos.forEach((p) => {
        const s = lc(p.status);
        if (['draft', 'cancelled'].includes(s)) return;
        const r = get(p.vendor_id, p.vendor);
        if (!r) return;
        r.po_value += p.total;
        if (!['billed', 'closed'].includes(s)) r.open_po += 1;
      });
      bills.forEach((b) => { if (b.status === 'void') return; const r = get(b.vendor_id, b.vendor); if (r) r.billed += b.total; });
      payments.forEach((p) => { const r = get(p.vendor_id, p.vendor); if (r) r.paid += p.amount; });
      return [...by.values()].filter((r) => r.po_value || r.billed || r.paid || r.outstanding).sort((a, b) => b.billed + b.po_value - (a.billed + a.po_value));
    },
  },
  vendor_ledger: {
    title: 'Vendor statement',
    description: 'Bills and payments made for one vendor, by date, with a running balance owed. Opening balances and vendor credits are not included.',
    inputs: ['bills_all', 'vpayments'],
    params: ['vendor'],
    fn: (bills, payments, { vendor } = {}) => {
      const id = String(vendor || '');
      if (!id) return [];
      const rows = bills
        .filter((b) => b.vendor_id === id && b.status !== 'void')
        .map((b) => ({ key: 'BILL ' + b.bill_id, date: b.date, type: 'Bill', ref: b.number, billed: b.total, paid: 0 }))
        .concat(payments.filter((p) => p.vendor_id === id).map((p) => ({ key: 'PAY ' + p.payment_id, date: p.date, type: 'Payment', ref: p.number, billed: 0, paid: p.amount })));
      rows.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.type.localeCompare(b.type));
      let bal = 0;
      rows.forEach((r) => { bal += r.billed - r.paid; r.balance = bal; });
      return rows;
    },
  },
  project_summary: {
    title: 'Project summary',
    description: 'Per Zoho project: contract value; invoices raised to the client this financial year (drafts and void left out) and what is still unpaid on all its invoices; costs booked to the project this financial year (vendor bills, expenses and journals tagged to it). A last row holds everything not tagged to a project, so the columns add up to the company totals.',
    inputs: ['projects', 'invoices_all', 'pnl_ytd'],
    params: ['today'],
    fn: (projects, invoices, pnl, p = {}) => {
      const fy = fyStart(/^\d{4}-\d{2}-\d{2}$/.test(p.today || '') ? p.today : istToday());
      const rows = projects.map((x) => ({
        project_id: x.project_id, project: x.project, customer_id: x.customer_id, customer: x.customer, status: x.status,
        contract_value: x.contract_value, invoiced: 0, receivable: 0, costs: x.cogs + x.expense, income: x.income, tagged: true,
      }));
      const byName = new Map(rows.map((r) => [lc(r.project), r]));
      const untagged = { project_id: '', project: 'Not tagged to a project', customer: '', status: '', contract_value: 0, invoiced: 0, receivable: 0, costs: 0, income: 0, tagged: false };
      invoices.filter((i) => !['void', 'draft'].includes(i.status)).forEach((i) => {
        const r = byName.get(lc(i.project)) || untagged;
        if (String(i.date) >= fy) r.invoiced += i.total;
        r.receivable += i.balance;
      });
      const totalCosts = top(pnl, 'cost_of_goods_sold') + top(pnl, 'operating_expense') + top(pnl, 'non_operating_expense');
      untagged.costs = totalCosts - rows.reduce((s, r) => s + r.costs, 0);
      untagged.income = top(pnl, 'operating_income') - rows.reduce((s, r) => s + r.income, 0);
      return rows
        .filter((r) => r.invoiced || r.receivable || r.costs || r.income || lc(r.status) === 'active')
        .sort((a, b) => b.invoiced + b.costs - (a.invoiced + a.costs) || b.contract_value - a.contract_value)
        .concat([untagged]);
    },
  },
  ...spendCalcs,
  ...cashflowCalcs,
  ...projectCalcs,
  exp_by_cat: {
    title: 'Expenses by category',
    description: 'Total of all expenses per expense account.',
    inputs: ['expenses'],
    fn: (expenses) => {
      const m = new Map();
      expenses.forEach((e) => { const k = e.category || '(no category)'; const r = m.get(k) || { category: k, total: 0, count: 0 }; r.total += e.total; r.count += 1; m.set(k, r); });
      return [...m.values()].sort((a, b) => b.total - a.total);
    },
  },
  exp_by_client: {
    title: 'Expenses by client',
    description: 'Total of all expenses per client they are booked to.',
    inputs: ['expenses'],
    fn: (expenses) => {
      const m = new Map();
      expenses.forEach((e) => { const k = e.customer || '(no client)'; const r = m.get(k) || { client: k, total: 0, count: 0 }; r.total += e.total; r.count += 1; m.set(k, r); });
      return [...m.values()].sort((a, b) => b.total - a.total);
    },
  },
};
