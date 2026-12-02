// The 19 Zoho Books queries behind v1 (reference/v1/store/datasets.json), as REST calls,
// plus cash_out (bank, cash and card transactions) for the Overview spending view.
// Each fetch returns { rows, truncated }. Titles/descriptions are shown in the UI as the
// source of every number.
import { zohoGet, zohoList, zohoListUntil } from './client.js';
import { istToday, cashWindowStart, monthStart, REPORT_MONTHS } from '../lib/dates.js';
import * as L from '../loaders/index.js';

const PNL = { is_new_flow: 'true', is_response_new_flow: 'true', response_option: '1', show_rows: 'non_zero', usestate: 'false' };

const list = (path, key, map, query) => async () => {
  const { items, truncated } = await zohoList(path, key, query);
  return { rows: items.map(map), truncated };
};

// Every transaction in each active bank, cash and card account dated from `from` on.
// Zoho ignores date filters on this list, so read each account newest first and stop once a
// page reaches back past `from`.
const bankTxnsSince = async (from) => {
  const { items: accounts } = await zohoList('/bankaccounts', 'bankaccounts', { filter_by: 'Status.Active' });
  let rows = [];
  let truncated = false;
  for (const a of accounts) {
    const r = await zohoListUntil(
      '/banktransactions',
      'banktransactions',
      { account_id: String(a.account_id), filter_by: 'Status.All', sort_column: 'date' },
      (page) => String(page[page.length - 1].date) < from,
    );
    truncated = truncated || r.truncated;
    rows = rows.concat(r.items.map(L.bankTxn).filter((t) => String(t.date) >= from).map((t) => ({ ...t, account_type: a.account_type || '' })));
  }
  return { rows, truncated };
};

const one = (fn) => async (params) => ({ rows: await fn(params), truncated: false });

const needId = (params, name) => {
  const id = String(params[name] || '');
  if (!/^\d+$/.test(id)) throw Object.assign(new Error(`${name} must be a Zoho id`), { status: 400 });
  return id;
};

export const datasets = {
  pnl_ytd: {
    title: 'Profit & Loss, FY to date',
    description: 'Zoho Books Profit and Loss for the current financial year to date (accrual basis).',
    fetch: one(async () => L.pnlYtd(await zohoGet('/reports/profitandloss', { ...PNL, filter_by: 'TransactionDate.YearToDate' }))),
  },
  pnl_monthly: {
    title: 'Profit & Loss by month',
    description: 'Zoho Books Profit and Loss for this month and the 11 before it.',
    fetch: one(async () =>
      L.pnlMonthly(
        await zohoGet('/reports/profitandloss', {
          ...PNL,
          filter_by: 'TransactionDate.ThisMonth',
          compare_with: 'TransactionDate.PreviousMonth',
          previous_periods: '11',
        }),
      ),
    ),
  },
  bank: {
    title: 'Bank & cash balances',
    description: 'Active bank, overdraft, FD and cash accounts with their balances as booked in Zoho Books.',
    fetch: list('/bankaccounts', 'bankaccounts', L.bank, { filter_by: 'Status.Active' }),
  },
  customers: {
    title: 'Client ledger balances',
    description: 'Every customer with what they currently owe and any unused credits.',
    fetch: list('/contacts', 'contacts', L.contact, { contact_type: 'customer' }),
  },
  vendors: {
    title: 'Vendor ledger balances',
    description: 'Every vendor with what ECOPATH currently owes them.',
    fetch: list('/contacts', 'contacts', L.contact, { contact_type: 'vendor' }),
  },
  invoices: {
    title: 'Unpaid client invoices',
    description: 'Invoices not yet fully paid.',
    fetch: list('/invoices', 'invoices', L.invoice, { filter_by: 'Status.Unpaid', sort_column: 'due_date' }),
  },
  invoices_all: {
    title: 'All invoices',
    description: 'Every invoice, any status.',
    fetch: list('/invoices', 'invoices', L.invoice, { sort_column: 'date', sort_order: 'D' }),
  },
  bills: {
    title: 'Unpaid vendor bills',
    description: 'Vendor bills not yet fully paid.',
    fetch: list('/bills', 'bills', L.bill, { filter_by: 'Status.Unpaid', sort_column: 'due_date', sort_order: 'A' }),
  },
  bills_all: {
    title: 'All vendor bills',
    description: 'Every vendor bill, any status.',
    fetch: list('/bills', 'bills', L.bill, { filter_by: 'Status.All', sort_column: 'date', sort_order: 'D' }),
  },
  pos: {
    title: 'Purchase orders',
    description: 'Purchase orders, newest first, with vendor, client (PO Customer field) and billing status.',
    fetch: list('/purchaseorders', 'purchaseorders', L.purchaseOrder, { sort_column: 'date', sort_order: 'D' }),
  },
  quotes: {
    title: 'Quotes',
    description: 'Every quote (estimate) with client, status and value.',
    fetch: list('/estimates', 'estimates', L.quote),
  },
  sorders: {
    title: 'Sales orders / PIs',
    description: 'Every sales order (proforma) with client, status and how much is invoiced.',
    fetch: list('/salesorders', 'salesorders', L.salesOrder),
  },
  cpayments: {
    title: 'Payments received',
    description: 'Every payment received from clients.',
    fetch: list('/customerpayments', 'customerpayments', L.customerPayment),
  },
  vpayments: {
    title: 'Payments made',
    description: 'Every payment made to vendors.',
    fetch: list('/vendorpayments', 'vendorpayments', L.vendorPayment),
  },
  expenses: {
    title: 'Expenses',
    description: 'Every expense with category, client and paid-through account.',
    fetch: list('/expenses', 'expenses', L.expense),
  },
  cash_out: {
    title: 'Bank, cash and card transactions',
    description: 'Every transaction in each active bank, cash and card account from the Monday 7 weeks ago or the 1st of the month 2 months ago, whichever is earlier, to today (India time), as recorded in Zoho Books.',
    fetch: () => bankTxnsSince(cashWindowStart(istToday())),
  },
  cash_12m: {
    title: 'Bank, cash and card transactions, 12 months',
    description: 'Every transaction in each active bank, cash and card account from the 1st of the month 11 months ago to today (India time), as recorded in Zoho Books.',
    fetch: () => bankTxnsSince(monthStart(istToday(), -(REPORT_MONTHS - 1))),
  },
  projects: {
    title: 'Projects & project profitability',
    description: 'Zoho projects with their value, plus income and costs tagged to each this financial year.',
    fetch: async () => {
      const { items, truncated } = await zohoList('/projects', 'projects', { filter_by: 'Status.All' });
      if (!items.length) return { rows: [], truncated };
      // TODO(verify): REST path. The report itself and its node keys (income,
      // cost_of_goods_sold, expense, profit; column 0 = all tagged projects) are verified.
      const report = await zohoGet('/reports/projectprofitabilitysummary', {
        ...PNL,
        filter_by: 'TransactionDate.YearToDate',
        compare_entities: [{ group: 'project', field: 'project_ids', value: items.map((p) => String(p.project_id)) }],
      });
      return { rows: L.projects(items, report), truncated };
    },
  },
  po_detail: {
    title: 'Purchase order line items',
    description: 'Line items of one purchase order: quantities ordered, received and billed.',
    params: ['po_id'],
    fetch: one(async (p) => L.poDetail(await zohoGet(`/purchaseorders/${needId(p, 'po_id')}`))),
  },
  so_detail: {
    title: 'Sales order line items',
    description: 'Line items of one sales order: quantities ordered and invoiced.',
    params: ['so_id'],
    fetch: one(async (p) => L.soDetail(await zohoGet(`/salesorders/${needId(p, 'so_id')}`))),
  },
  inv_detail: {
    title: 'Invoice line items',
    description: 'Line items of one invoice.',
    params: ['inv_id'],
    fetch: one(async (p) => L.invDetail(await zohoGet(`/invoices/${needId(p, 'inv_id')}`))),
  },
};
