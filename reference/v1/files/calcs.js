dash.calc('kpi_pl', {title: 'Headline P&L figures', description: 'Top-level totals from the FY Profit and Loss.', inputs: ['pnl_ytd'], fn: (pnl) => {
  const top = (k) => { const r = pnl.find((x) => x.key === k); return r ? Number(r.amount) || 0 : 0; };
  const revenue = top('operating_income'); const gross = top('gross_profit'); const net = top('net_profit_loss');
  return [{revenue: revenue, gross: gross, gross_margin: revenue ? gross / revenue : null, net: net, net_abs: Math.abs(net), other_income: top('non_operating_income')}];
}});
dash.calc('kpi_cash', {title: 'Net cash and bank', description: 'Sum of all active bank, FD, cash and payroll account balances, with overdrafts as negatives.', inputs: ['bank'], fn: (bank) => {
  const cash = bank.reduce((s, r) => s + (Number(r.balance) || 0), 0);
  const od = bank.filter((r) => Number(r.balance) < 0 && r.type === 'bank').reduce((s, r) => s + Number(r.balance), 0);
  return [{cash: cash, od: od}];
}});
dash.calc('kpi_burn', {title: 'Monthly net loss and months of cash', description: 'Average accrual net loss over the last three complete months, and net cash divided by it.', inputs: ['pnl_monthly', 'kpi_cash'], fn: (months, cashRows) => {
  const full = months.slice(0, -1).slice(-3);
  const burn = full.length ? -full.reduce((s, m) => s + (Number(m.net) || 0), 0) / full.length : null;
  const cash = cashRows && cashRows[0] ? cashRows[0].cash : null;
  return [{burn: burn, cover: burn && burn > 0 && cash != null ? cash / burn : null}];
}});
dash.calc('kpi_ledger', {title: 'Receivables and payables', description: 'What clients owe ECOPATH and what ECOPATH owes vendors, summed from the Zoho ledgers.', inputs: ['customers', 'vendors'], fn: (customers, vendors) => {
  const owe = customers.filter((r) => r.receivable > 0); const due = vendors.filter((r) => r.payable > 0);
  return [{ar: owe.reduce((s, r) => s + r.receivable, 0), ar_n: owe.length, ap: due.reduce((s, r) => s + r.payable, 0), ap_n: due.length}];
}});
dash.calc('kpi_po', {title: 'Open purchase orders', description: 'Purchase orders not yet fully billed, leaving out drafts, cancelled and closed ones.', inputs: ['pos'], fn: (pos) => {
  const st = (r) => String(r.status || '').toLowerCase();
  const open = pos.filter((r) => !['draft', 'cancelled', 'billed', 'closed'].includes(st(r)));
  return [{open_po: open.reduce((s, r) => s + r.total, 0), open_po_n: open.length, draft_n: pos.filter((r) => st(r) === 'draft').length}];
}});
dash.calc('kpi_proj', {title: 'Share tagged to projects', description: 'Income and costs tagged to a Zoho project, as a share of the FY Profit and Loss totals.', inputs: ['projects', 'pnl_ytd'], fn: (projects, pnl) => {
  const top = (k) => { const r = pnl.find((x) => x.key === k); return r ? Number(r.amount) || 0 : 0; };
  const inc = projects.reduce((s, r) => s + r.income, 0); const cost = projects.reduce((s, r) => s + r.cogs + r.expense, 0);
  const revenue = top('operating_income'); const costs = top('cost_of_goods_sold') + top('operating_expense') + top('non_operating_expense');
  return [{tagged_income: inc, tagged_cost: cost, coverage: revenue ? inc / revenue : null, cost_coverage: costs ? cost / costs : null}];
}});
dash.calc('monthly', {title: 'Income and costs by month', description: 'Costs are cost of goods sold plus operating and non-operating expenses.', inputs: ['pnl_monthly'], fn: (months) => months.map((m) => ({month: m.month, income: m.income, costs: m.cogs + m.opex + m.other_expense, net: m.net}))});
dash.calc('client_summary', {title: 'Client summary', description: 'Per client: quotes, sales orders and invoices raised (drafts and void left out of orders and invoices), payments received, ledger balance, expenses booked to them, and POs whose Customer field names them.', inputs: ['customers', 'quotes', 'sorders', 'invoices_all', 'cpayments', 'expenses', 'pos'], fn: (customers, quotes, sorders, invoices, payments, expenses, pos) => {
  const by = new Map();
  const get = (id, name) => { id = String(id || ''); if (!id) return null; if (!by.has(id)) by.set(id, {id: id, name: name, quoted: 0, ordered: 0, invoiced: 0, received: 0, outstanding: 0, credits: 0, expenses: 0, po_value: 0, n_po: 0}); const r = by.get(id); if (!r.name && name) r.name = name; return r; };
  customers.forEach((c) => { const r = get(c.id, c.name); r.outstanding = c.receivable; r.credits = c.credits; });
  quotes.filter((q) => !['declined', 'expired'].includes(q.status)).forEach((q) => { const r = get(q.customer_id, q.customer); if (r) r.quoted += q.total; });
  sorders.filter((s) => !['void', 'draft'].includes(s.status)).forEach((s) => { const r = get(s.customer_id, s.customer); if (r) r.ordered += s.total; });
  invoices.filter((i) => !['void', 'draft'].includes(i.status)).forEach((i) => { const r = get(i.customer_id, i.customer); if (r) r.invoiced += i.total; });
  payments.forEach((p) => { const r = get(p.customer_id, p.customer); if (r) r.received += p.amount; });
  expenses.forEach((e) => { const r = get(e.customer_id, e.customer); if (r) r.expenses += e.total; });
  const list = [...by.values()];
  pos.filter((p) => p.customer && !['cancelled'].includes(String(p.status).toLowerCase())).forEach((p) => { const r = list.find((c) => ecMatch(c.name, p.customer)); if (r) { r.po_value += p.total; r.n_po += 1; } });
  return list.filter((r) => r.quoted || r.ordered || r.invoiced || r.received || r.outstanding || r.credits || r.expenses || r.po_value).sort((a, b) => (b.invoiced + b.ordered) - (a.invoiced + a.ordered) || b.quoted - a.quoted);
}});
dash.calc('client_ledger', {title: 'Client statement', description: 'Invoices (debits) and payments received (credits) for the picked client, by date, with a running balance. Opening balances and credit notes are not included.', inputs: ['invoices_all', 'cpayments'], fn: (invoices, payments) => {
  const id = String(dash.params().client || ''); if (!id) return [];
  const rows = invoices.filter((i) => i.customer_id === id && !['void', 'draft'].includes(i.status)).map((i) => ({key: 'INV ' + i.number, date: i.date, type: 'Invoice', ref: i.number, debit: i.total, credit: 0}))
    .concat(payments.filter((p) => p.customer_id === id).map((p) => ({key: 'PAY ' + p.number, date: p.date, type: 'Payment', ref: p.number, debit: 0, credit: p.amount})));
  rows.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.type.localeCompare(b.type));
  let bal = 0; rows.forEach((r) => { bal += r.debit - r.credit; r.balance = bal; });
  return rows;
}});
dash.calc('vendor_summary', {title: 'Vendor summary', description: 'Per vendor: PO value (drafts and cancelled left out), open POs, bills (void left out), payments made and ledger balance.', inputs: ['vendors', 'pos', 'bills_all', 'vpayments'], fn: (vendors, pos, bills, payments) => {
  const by = new Map();
  const get = (id, name) => { id = String(id || name || ''); if (!id) return null; if (!by.has(id)) by.set(id, {id: id, name: name, po_value: 0, open_po: 0, billed: 0, paid: 0, outstanding: 0}); const r = by.get(id); if (!r.name && name) r.name = name; return r; };
  vendors.forEach((v) => { const r = get(v.id, v.name); r.outstanding = v.payable; });
  pos.forEach((p) => { const s = String(p.status).toLowerCase(); if (['draft', 'cancelled'].includes(s)) return; const r = get(p.vendor_id, p.vendor); if (!r) return; r.po_value += p.total; if (!['billed', 'closed'].includes(s)) r.open_po += 1; });
  bills.forEach((b) => { if (b.status === 'void') return; const r = get(b.vendor_id, b.vendor); if (r) r.billed += b.total; });
  payments.forEach((p) => { const r = get(p.vendor_id, p.vendor); if (r) r.paid += p.amount; });
  return [...by.values()].filter((r) => r.po_value || r.billed || r.paid || r.outstanding).sort((a, b) => (b.billed + b.po_value) - (a.billed + a.po_value));
}});
dash.calc('vendor_ledger', {title: 'Vendor statement', description: 'Bills (what ECOPATH owes) and payments made for the picked vendor, by date, with a running balance owed. Opening balances and vendor credits are not included.', inputs: ['bills_all', 'vpayments'], fn: (bills, payments) => {
  const id = String(dash.params().vendor || ''); if (!id) return [];
  const rows = bills.filter((b) => b.vendor_id === id && b.status !== 'void').map((b) => ({key: 'BILL ' + b.bill_id, date: b.date, type: 'Bill', ref: b.number, billed: b.total, paid: 0}))
    .concat(payments.filter((p) => p.vendor_id === id).map((p) => ({key: 'PAY ' + p.payment_id, date: p.date, type: 'Payment', ref: p.number, billed: 0, paid: p.amount})));
  rows.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.type.localeCompare(b.type));
  let bal = 0; rows.forEach((r) => { bal += r.billed - r.paid; r.balance = bal; });
  return rows;
}});
dash.calc('exp_by_cat', {title: 'Expenses by category', description: 'Total of all expenses in Zoho Books per expense account.', inputs: ['expenses'], fn: (expenses) => {
  const m = new Map(); expenses.forEach((e) => { const k = e.category || '(no category)'; const r = m.get(k) || {category: k, total: 0, count: 0}; r.total += e.total; r.count += 1; m.set(k, r); });
  return [...m.values()].sort((a, b) => b.total - a.total);
}});
dash.calc('exp_by_client', {title: 'Expenses by client', description: 'Total of all expenses in Zoho Books per client they are booked to.', inputs: ['expenses'], fn: (expenses) => {
  const m = new Map(); expenses.forEach((e) => { const k = e.customer || '(no client)'; const r = m.get(k) || {client: k, total: 0, count: 0}; r.total += e.total; r.count += 1; m.set(k, r); });
  return [...m.values()].sort((a, b) => b.total - a.total);
}});
