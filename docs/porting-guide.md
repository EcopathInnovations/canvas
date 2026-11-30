# v1 architecture and porting guide

The v1 dashboard is a Claude "Dashboard" artifact. Its page and scripts (in `artifact-export/files/`) depend on a runtime the artifact provides, so they can't be opened as a plain web page. This guide describes what each piece does so it can be rebuilt as a standalone app.

## The `dash.*` runtime (what v1 relied on)

| v1 call | What it does | Standalone equivalent |
|---|---|---|
| dataset in `store/datasets.json` | One Zoho Books API call, run in the reader's browser via the Zoho MCP connector with the reader's own access | Server-side Zoho Books API client (OAuth refresh token in `.env`), one function per dataset, cached |
| `dash.loader(id, {fn})` | Turns a raw Zoho answer into rows; may call again for more pages (`call`) | The same function, server-side, after the fetch |
| `dash.calc(id, {inputs, fn})` | Derived table/number from one or more datasets, re-runs when inputs or filters change | Pure function in the API layer or client state selector |
| `dash.draw(name, fn)` + `data-draw` | Renders one element whenever data or filters change | A UI component |
| `dash.data(id)` | `{status, data, truncated}` for a dataset or calc | Data-fetching hook (e.g. React Query / SWR) |
| `dash.params()` / `dash.setParams()` | Page filters: selected client, vendor, open document, expense filters | URL search params / router state |
| `dash.onData(fn)` | Re-run on any change | Effect on state change |
| `dash.colors` | Series colours | Theme tokens |
| `data-source` / `data-field` marks | Let readers trace every number to its query | Keep: show source + "as of" time per card/table |
| CSS vars `--cds-*`, `--color-*`, `--font-anthropic-*` | Artifact design tokens | Replace with the app's own tokens |

`ZohoMCP_executeTool` wraps the Zoho Books REST API: `body.arguments.query_params` → query string, `path_variables` → URL path ids, `tool_name` ↔ endpoint (e.g. `ZohoBooks_list_invoices` → `GET /books/v3/invoices`).

## Files

- `core.js` — formatting (`ecf.inr`, `ecf.full`, `ecf.pct`, `ecf.date`, `ecf.past`), name matching (`ecMatch`), generic table renderer (`ecTable`), KPI renderer (`ecKpi`), pager for Zoho list endpoints (`ecPager`), detail-document flattener (`ecDetail`).
- `loaders.js` — maps each Zoho answer to flat rows. Column lists here are the de-facto data model (see below).
- `calcs.js` — business definitions (KPIs, client/vendor summaries, statements, expense rollups).
- `overview.js` — Overview tab: headline sentence, 8 KPI cards, monthly income-vs-cost bar chart (d3 v7), bank table, P&L tree.
- `tabs.js` — tab switching and every other table and drill-down.
- `index.html` — layout and styles. Tabs: Overview · Clients & projects · Orders & invoices · Purchases & vendors · Expenses · Site work (placeholder for Powerplay).

## Data model (rows produced by the loaders)

- `pnl_ytd`: id, key (top-level node_name or ''), section, line, depth, amount
- `pnl_monthly`: month, from, income, cogs, opex, other_income, other_expense, net
- `bank`: account, type, bank, balance
- `customers` / `vendors`: id, name, receivable, payable, credits
- `invoices` / `invoices_all`: invoice_id, number, customer_id, customer, project, reference, date, due_date, status, total, balance
- `bills` / `bills_all`: bill_id, number, vendor_id, vendor, date, due_date, status, total, balance
- `pos`: purchaseorder_id, number, date, vendor_id, vendor, customer (from cf_customer), status, billed, received, total, created_by
- `quotes`: estimate_id, number, customer_id, customer, date, status, total
- `sorders`: salesorder_id, number, reference, customer_id, customer, date, status, invoiced_status, paid_status, total, invoiced
- `cpayments`: payment_id, number, customer_id, customer, date, mode, amount, unused, invoices, account
- `vpayments`: payment_id, number, vendor_id, vendor, date, amount, bills, description, account
- `expenses`: expense_id, date, category, description, customer_id, customer, vendor, paid_through, total, status
- `projects`: project_id, project, customer_id, customer, status, contract_value, income, cogs, expense, profit
- `po_detail` / `so_detail` / `inv_detail`: one row per line item with the document header repeated on each row (line = 0 if no lines)

## Business definitions (calcs.js)

- **Revenue** = P&L `operating_income`, FY to date. **Gross margin** = `gross_profit / revenue` (as booked). **Net** = `net_profit_loss`. **Other income** = `non_operating_income`.
- **Net cash** = sum of all active bank/FD/cash/payroll balances; overdraft = negative balances on `type === 'bank'`.
- **Burn** = average net loss of the last 3 *complete* months (current month excluded). **Months of cash** = net cash / burn.
- **Receivables / payables** = sum of positive client receivables / vendor payables, with counts.
- **Open POs** = POs not in draft, cancelled, billed or closed.
- **Project coverage** = project-tagged income / FY revenue; tagged cost / (COGS + opex + non-operating expense).
- **Client summary** (per client): quoted (excl. declined/expired), ordered and invoiced (excl. draft/void), received, owes now, unused credit, expenses booked, POs raised (matched by name on PO Customer field, excl. cancelled). Sorted by invoiced + ordered.
- **Client statement**: invoices (debit) and payments (credit) by date with running balance; no opening balance or credit notes.
- **Vendor summary**: PO value (excl. draft/cancelled), open POs, billed (excl. void), paid, owed.
- **Vendor statement**: bills and payments by date with running balance owed.
- **Expenses by category / by client**: totals and counts.

## Suggested shape for the standalone app (to decide with the founders)

- Next.js (or similar) + Postgres, deployed on a free subdomain (Vercel/Render), PWA manifest for phone install.
- Server-side sync from Zoho Books into Postgres on a schedule (and on demand), so the app is fast and works for team members who have no Zoho login.
- Auth with roles: founder (all), site engineer / accounts / purchase (limited views); row-level scoping by client/site where needed.
- App-native tables for what Zoho doesn't hold: approvals, petty-cash requests (then pushed to Zoho Expense), and Powerplay data once its access route is confirmed.
