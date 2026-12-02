# ECOPATH Founders' Dashboard

Internal dashboard for **ECOPATH** (Eco Path Innovation Pvt Ltd, Bengaluru), a road-infrastructure and zero-cement concrete company. Users today: the two founders (CEO and CTO). An investor view is parked.

> **This repo is public for now.** Do not commit financial figures, real Zoho responses, client data, credentials or tokens. Real fixtures go in `backend/test/fixtures/private/` (gitignored). The data-quality findings and the financial snapshot live outside the repo until it is private.

## Where this stands

- **v1** was a Claude dashboard artifact (https://claude.ai/artifact/XqvZH2UJa7yHQ7jEMBFamv) reading Zoho Books live via the Zoho MCP connector. Its export is in `reference/v1/` for reference only; it runs on the artifact's `dash.*` runtime and does not run standalone. `docs/porting-guide.md` explains every piece.
- **This repo** is the standalone app: `backend/` (Node + Express) and `frontend/` (Vite + React), plain JavaScript (ES modules). Milestone 1 is read-only parity with v1.
- **Goals stated by the founders:** team logins with limited views (founders see everything); data entry and approvals in the app; installable on a phone (PWA), no custom domain needed; comprehensive (orders, work status, task assignments, POs, ledgers, inventory); **client is the main drill-down axis**.

## Layout

```
package.json            npm workspaces; npm run dev | test | build | start
backend/src/config.js   env settings (backend/.env, see .env.example)
backend/src/zoho/       auth.js (refresh token → access token), client.js (GET + paging), datasets.js (the 19 v1 queries + cash_out)
backend/src/loaders/    Zoho answer → flat rows (the data model)
backend/src/calcs/      business definitions (KPIs, summaries, statements)
backend/src/cache.js    in-memory TTL cache (to be replaced by a Postgres sync)
backend/src/routes/     GET /api/health, /api/sources, /api/data/:id[?client=&vendor=&po_id=&so_id=&inv_id=&fresh=1]
backend/test/           node:test, made-up fixtures only
frontend/src/pages/     one page per v1 tab + client, vendor and document drill-downs
frontend/src/lib/       format.js (₹ formatting), api.js (useData hook), match.js (copy of backend name match)
frontend/public/        PWA manifest, icon, service worker (never caches /api)
reference/v1/           v1 export, untouched
docs/porting-guide.md   v1 architecture, data model, business definitions
```

Dev: backend on :3001, Vite on :5173 proxying `/api`. Production: `npm run build && npm start` serves the built frontend from the backend.

## Data sources

| Source | Status | Holds |
|---|---|---|
| Zoho Books, org **Eco Path Innovations Private Limited**, `organization_id=60076310109` | Wired (REST, needs OAuth Self Client) | P&L, bank, client/vendor ledgers, invoices, bills, POs, sales orders, quotes, payments, expenses, projects |
| Zoho Books, older LLP org (`60029916787`) | Not accessible | Excluded |
| Powerplay | Not connected; API vs exports to confirm | Work progress, tasks, site inventory, labour and site expenses |
| Zoho Payroll, Google Drive, Gmail (founders + accounts@ only) | Not connected | |

Zoho Books does not track stock; inventory must come from Powerplay.

## Decisions already made

- Petty cash and cash transfers are recorded in Zoho Books / Zoho Expense, not WhatsApp.
- Founders-only scope for now; client is the primary drill-down.
- Overview spending (KAN-4, agreed 2026-11-30): "expenses" means **cash paid out** of bank, cash and card accounts (vendor advances count when paid), not costs booked. Transfers between ECOPATH accounts, loans and refunds are not spending. Money into the Zoho Payroll clearing account is salary. **Salaries** are fixed monthly salaries only, founders included; reimbursements, allowances and EMIs are expenses. Weeks run Monday to Sunday, India time. Code: `backend/src/calcs/spend.js`.
- Monthly Report (agreed 2026-11-30) is **cash basis**: revenue is only money from clients that has reached an ECOPATH account. Invoiced but unpaid is **trade receivables**; billed by vendors but unpaid is **trade payables** (to be paid, not an expense). Both are shown apart from the monthly lines. Code: `backend/src/calcs/cashflow.js`.
- Eco Path Innovation Pvt Ltd started on 10 June 2026, taking over from the LLP. Nothing before then belongs in this org's figures; the Monthly Report starts at June 2026.
- Projects stay the axis for the project summary even though tagging is sparse; an "untagged" row keeps totals honest.

## Known data-quality problems

Project tagging in Zoho is sparse, some direct costs are booked as operating expenses (gross margin overstated), most bank accounts have no bank feed, and POs link to clients only via a free-text field. Surface these caveats in the UI rather than hiding them. Details are kept outside the repo while it is public.

## Conventions

- Company name is always **ECOPATH** (all caps). The client Emmvee Solar is written **EMMVEE**.
- Money in INR, Indian grouping (`en-IN`); short ₹x.xx Cr / ₹x.x L, full ₹12,34,567; true minus (−).
- Financial year starts 1 April. P&L is accrual basis, as booked.
- Draft and void documents are never counted as invoiced/ordered.
- Every number on screen shows its source and "as of" time (`<Source>` component).
- Look follows the ECOPATH investor deck (Nov 2026): dark green-black ground, ECOPATH green `#3cb54a`, DM Sans, tracked uppercase labels. Tokens are at the top of `frontend/src/styles.css`; the logo in `frontend/public/logo.png` is cropped from the deck until an original file is supplied.

## Zoho Books API notes

- REST base `https://www.zohoapis.in/books/v3` (India DC); header `Authorization: Zoho-oauthtoken …`; `organization_id` on every call.
- Lists: `per_page=200`, follow `page_context.has_more_page`; stop at 10 pages and flag `truncated`.
- Prefer base-currency fields: `bcy_balance`, `bcy_amount`, `bcy_total`, `outstanding_*_amount_bcy`, `unused_credits_receivable_amount_bcy`.
- P&L (`/reports/profitandloss`, `is_new_flow=true`, `is_response_new_flow=true`, `response_option=1`): tree under `profit_and_loss.accounts`; top-level `node_name`s `operating_income`, `cost_of_goods_sold`, `gross_profit`, `operating_expense`, `non_operating_income`, `non_operating_expense`, `net_profit_loss`. Use `values[i].total_sub_account` (falls back to `total`). Monthly: `compare_with=TransactionDate.PreviousMonth`, `previous_periods=11`; labels in `page_context.date_range[]`.
- Project profitability: `compare_entities=[{group:'project', field:'project_ids', value:[ids]}]`; column 0 is the total. **Unverified:** the REST path (`/reports/projectprofitabilitysummary` is a guess) and the node keys `income`/`expense`/`profit`.
- POs carry the client in custom field `cf_customer` (free text), matched by normalised name.
- Errors: `status === 'failure'` or non-zero `code`.

## Open questions to verify with live data

1. Order of `pnl_monthly` columns. The loader now sorts by `from_date`, so burn and the chart no longer depend on it, but confirm.
2. Project profitability REST path (node keys and column layout were verified on 2026-11-30).
3. Whether `/banktransactions` honours any date filter (it ignored `date_start`/`date_end` when tested), and the transaction types used for card payments.

## Rules for working here

- Never commit credentials. Use `backend/.env` (gitignored).
- Read-only against Zoho Books unless a founder explicitly asks for a write feature; any write-back needs sign-off on the exact call. `zoho/client.js` exposes GET only on purpose.
- Don't change the business definitions in `backend/src/calcs/` without saying so; they were agreed with the founders.
- Keep `frontend/src/lib/match.js` in step with `backend/src/calcs/match.js`.
