// Ported from reference/v1/files/loaders.js. Each mapper turns one Zoho item (or report)
// into a flat row. These column lists are the app's data model (docs/porting-guide.md).

const num = (v) => Number(v) || 0;
const bcy = (x, base, fallback) => num(x[base] != null ? x[base] : x[fallback]);
const str = (v) => String(v || '');

// Value of a report node: prefer total including sub-accounts.
const nodeValue = (v = {}) =>
  typeof v.total_sub_account === 'number' ? v.total_sub_account : typeof v.total === 'number' ? v.total : 0;

export function pnlYtd(body) {
  const root = body.profit_and_loss;
  if (!root) throw new Error(body.message || 'Zoho Books returned no Profit and Loss report');
  const rows = [];
  const walk = (nodes, section, depth) => {
    for (const n of nodes || []) {
      const sec = depth === 0 ? n.node_name || n.name : section;
      rows.push({
        id: String(n.account_id || n.node_name || `${sec}-${n.name}`),
        key: depth === 0 ? n.node_name || '' : '',
        section: sec,
        line: n.name,
        depth,
        amount: nodeValue((n.values && n.values[0]) || {}),
      });
      walk(n.accounts, sec, depth + 1);
    }
  };
  walk(root.accounts, '', 0);
  return rows;
}

// One row per month. Rows are sorted oldest → newest by `from` date, because the burn
// KPI and the chart depend on that order and Zoho's column order is not verified
// (v1 assumed oldest first). Leading months with no activity are dropped.
export function pnlMonthly(body) {
  const root = body.profit_and_loss;
  if (!root) throw new Error(body.message || 'Zoho Books returned no Profit and Loss report');
  const ranges = body.page_context?.date_range || [];
  const tops = {};
  for (const n of root.accounts || []) tops[n.node_name] = n.values || [];
  const g = (k, i) => nodeValue((tops[k] || [])[i]);
  const rows = ranges.map((r, i) => ({
    month: r.date_range_label,
    from: r.from_date,
    income: g('operating_income', i),
    cogs: g('cost_of_goods_sold', i),
    opex: g('operating_expense', i),
    other_income: g('non_operating_income', i),
    other_expense: g('non_operating_expense', i),
    net: g('net_profit_loss', i),
  }));
  rows.sort((a, b) => str(a.from).localeCompare(str(b.from)));
  while (rows.length && !rows[0].income && !rows[0].cogs && !rows[0].opex && !rows[0].net) rows.shift();
  return rows;
}

export const bank = (x) => ({
  account_id: str(x.account_id),
  account: x.account_name,
  type: x.account_type,
  bank: x.bank_name || '',
  balance: bcy(x, 'bcy_balance', 'balance'),
});

export const contact = (c) => ({
  id: String(c.contact_id),
  name: c.contact_name,
  receivable: bcy(c, 'outstanding_receivable_amount_bcy', 'outstanding_receivable_amount'),
  payable: bcy(c, 'outstanding_payable_amount_bcy', 'outstanding_payable_amount'),
  credits: num(c.unused_credits_receivable_amount_bcy),
});

export const invoice = (x) => ({
  invoice_id: String(x.invoice_id),
  number: x.invoice_number,
  customer_id: str(x.customer_id),
  customer: x.customer_name,
  project: x.project_name || '',
  reference: x.reference_number || '',
  date: x.date,
  due_date: x.due_date,
  status: x.status,
  total: num(x.total),
  balance: num(x.balance),
});

export const bill = (x) => ({
  bill_id: String(x.bill_id),
  number: x.bill_number,
  vendor_id: str(x.vendor_id),
  vendor: x.vendor_name,
  date: x.date,
  due_date: x.due_date,
  status: x.status,
  total: num(x.total),
  balance: num(x.balance),
});

export const purchaseOrder = (x) => ({
  purchaseorder_id: String(x.purchaseorder_id),
  number: x.purchaseorder_number,
  date: x.date,
  vendor_id: str(x.vendor_id),
  vendor: x.vendor_name,
  customer: x.cf_customer || '', // free-text PO custom field "Customer"
  status: x.status || x.order_status,
  billed: x.billed_status || '',
  received: x.received_status || '',
  total: num(x.total),
  created_by: x.created_by_name || '',
});

export const quote = (x) => ({
  estimate_id: String(x.estimate_id),
  number: x.estimate_number,
  customer_id: str(x.customer_id),
  customer: x.customer_name,
  date: x.date,
  status: x.status,
  total: num(x.total),
});

export const salesOrder = (x) => ({
  salesorder_id: String(x.salesorder_id),
  number: x.salesorder_number,
  reference: x.reference_number || '',
  customer_id: str(x.customer_id),
  customer: x.customer_name,
  date: x.date,
  status: x.order_status || x.status,
  invoiced_status: x.invoiced_status || '',
  paid_status: x.paid_status || '',
  total: num(x.total),
  invoiced: num(x.total_invoiced_amount),
});

export const customerPayment = (x) => ({
  payment_id: String(x.payment_id),
  number: str(x.payment_number),
  customer_id: str(x.customer_id),
  customer: x.customer_name,
  date: x.date,
  mode: x.payment_mode || '',
  amount: bcy(x, 'bcy_amount', 'amount'),
  unused: bcy(x, 'bcy_unused_amount', 'unused_amount'),
  invoices: x.invoice_numbers || '',
  account: x.account_name || '',
});

export const vendorPayment = (x) => ({
  payment_id: String(x.payment_id),
  number: str(x.payment_number),
  vendor_id: str(x.vendor_id),
  vendor: x.vendor_name,
  date: x.date,
  amount: bcy(x, 'bcy_amount', 'amount'),
  bills: x.bill_numbers || '',
  description: x.description || '',
  account: x.paid_through_account_name || '',
});

export const expense = (x) => ({
  expense_id: String(x.expense_id),
  date: x.date,
  category: x.account_name || '',
  description: x.description || '',
  customer_id: str(x.customer_id),
  customer: x.customer_name || '',
  vendor: x.vendor_name || '',
  paid_through: x.paid_through_account_name || '',
  total: bcy(x, 'bcy_total', 'total'),
  status: x.status || '',
});

// One bank, cash or card account transaction. `out` is true when money left the account
// (Zoho marks those 'credit' from the account's side).
export const bankTxn = (x) => ({
  txn_id: String(x.transaction_id),
  date: x.date,
  account_id: str(x.account_id),
  account: x.account_name || '',
  type: x.transaction_type || '',
  type_label: x.transaction_type_formatted || x.transaction_type || '',
  status: x.status || '',
  out: x.debit_or_credit === 'credit',
  amount: num(x.amount),
  offset: x.offset_account_name || '',
  payee: x.payee || '',
  description: x.description || '',
});

// Document detail: one row per line item with the header repeated (line 0 if none).
const detail = (key, head, line) => (body) => {
  const d = body[key];
  if (!d) throw new Error(body.message || 'Zoho Books returned no document');
  const h = head(d);
  const rows = (d.line_items || []).map((li, i) => ({ line: i + 1, ...h, ...line(li) }));
  return rows.length ? rows : [{ line: 0, ...h }];
};

const lineBase = (li) => ({
  item: li.name || '',
  description: li.description || '',
  unit: li.unit || '',
  qty: num(li.quantity),
  rate: num(li.rate),
  amount: num(li.item_total),
});

export const poDetail = detail(
  'purchaseorder',
  (d) => ({
    number: d.purchaseorder_number,
    vendor: d.vendor_name,
    date: d.date,
    status: d.status,
    billed_status: d.billed_status || '',
    received_status: d.received_status || '',
    for_client: d.custom_field_hash?.cf_customer || d.delivery_customer_name || '',
    po_total: num(d.total),
  }),
  (li) => ({ ...lineBase(li), received: num(li.quantity_marked_as_received), billed: num(li.quantity_billed) }),
);

export const soDetail = detail(
  'salesorder',
  (d) => ({
    number: d.salesorder_number,
    customer: d.customer_name,
    reference: d.reference_number || '',
    date: d.date,
    status: d.order_status || d.status,
    invoiced_status: d.invoiced_status || '',
    so_total: num(d.total),
  }),
  (li) => ({ ...lineBase(li), invoiced: num(li.quantity_invoiced) }),
);

export const invDetail = detail(
  'invoice',
  (d) => ({
    number: d.invoice_number,
    customer: d.customer_name,
    project: d.project_name || '',
    date: d.date,
    due_date: d.due_date,
    status: d.status,
    inv_total: num(d.total),
    balance: num(d.balance),
  }),
  lineBase,
);

// Projects list + project profitability report. Column 0 of the report is the total;
// project columns follow in page_context.compare_entities[0].values order.
// Node keys (income, cost_of_goods_sold, expense, profit) and the column layout were checked
// against a live response on 2026-11-30: column 0 is all tagged projects, whatever is selected.
export function projects(list, report) {
  const root = report?.project_profitability_summary || {};
  const ce = report?.page_context?.compare_entities?.[0];
  const order = (ce?.values || []).map((v) => String(v.id));
  const tops = {};
  for (const n of root.accounts || []) tops[n.node_name] = n.values || [];
  const g = (k, i) => nodeValue((tops[k] || [])[i]);
  return list.map((p) => {
    const i = order.indexOf(String(p.project_id));
    const c = i >= 0 ? i + 1 : -1;
    return {
      project_id: String(p.project_id),
      project: p.project_name,
      customer_id: str(p.customer_id),
      customer: p.customer_name,
      status: p.status,
      contract_value: num(p.rate),
      income: c > 0 ? g('income', c) : 0,
      cogs: c > 0 ? g('cost_of_goods_sold', c) : 0,
      expense: c > 0 ? g('expense', c) : 0,
      profit: c > 0 ? g('profit', c) : 0,
    };
  });
}
