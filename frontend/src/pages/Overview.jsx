import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData, rowsOf } from '../lib/api.js';
import { inr, full, pct, date } from '../lib/format.js';
import { Kpi, Table, Source, Callout } from '../components/ui.jsx';
import MonthlyChart from '../components/MonthlyChart.jsx';
import { short, periodOption } from '../lib/periods.js';

const neg = (v) => (v < 0 ? 'bad' : 'ok');
const weekday = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });

// Cash in the bank: the three accounts the founders watch (cash_in_bank calc).
function CashInBank() {
  const d = useData('cash_in_bank');
  const rows = rowsOf(d);
  const missing = rows.filter((r) => r.key !== 'total' && !r.found);
  const tip = d.status === 'ok' ? `${d.data.title}: ${d.data.description}` : '';
  return (
    <>
      <h2>Cash in the bank</h2>
      <section className="kpis">
        {(rows.length ? rows : [{ key: 'total', label: 'Total' }]).map((r) => (
          <div className={`kpi${r.key === 'total' ? ' lead' : ''}`} key={r.key} title={tip}>
            <span>{r.label}</span>
            <b className={r.balance < 0 ? 'bad' : ''}>{d.status === 'loading' ? '…' : d.status === 'error' ? '—' : r.key !== 'total' && !r.found ? 'Not found' : inr(r.balance)}</b>
            <small>{r.key === 'total' ? 'Net of the overdraft' : r.account}</small>
          </div>
        ))}
      </section>
      {missing.length > 0 && <Callout>No active Zoho account matched: {missing.map((r) => r.label).join(', ')}.</Callout>}
      <Source d={d} />
    </>
  );
}

const Card = ({ kind, lead, tip, open, off, children }) => (
  <button type="button" className={`kpi click${lead ? ' lead' : ''}`} title={tip} onClick={() => open(kind)} disabled={off}>
    {children}
  </button>
);

// All cash paid out in a week or month (KAN-4, monthly added 2026-11-30). Clicking a card opens
// the payments behind it on the Expenses tab.
function CashPaid() {
  const nav = useNavigate();
  const [view, setView] = useState('weekly');
  const [key, setKey] = useState('');
  const d = useData('spend_periods', { view });
  const rows = rowsOf(d);
  const r = rows.find((x) => x.key === key) || rows[0];
  const monthly = view === 'monthly';
  const unit = monthly ? 'month' : 'week';
  const tip = d.status === 'ok' ? `${d.data.title}: ${d.data.description}. Click to see the payments.` : '';
  const val = (v) => (d.status === 'loading' ? '…' : r ? inr(v) : '—');
  const latest = rows[0]?.latest_entry;
  const change = r && r.prev_total != null ? r.total - r.prev_total : null;
  const open = (kind) => {
    if (!r) return;
    const q = new URLSearchParams({ pview: view, pfrom: r.from });
    if (kind) q.set('pkind', kind);
    nav(`/expenses?${q}#cash-paid`);
  };
  const card = { tip, open, off: !r };
  return (
    <>
      <h2>Cash paid</h2>
      <div className="filters">
        <select value={view} onChange={(e) => { setView(e.target.value); setKey(''); }}>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
        <select value={r?.key || ''} onChange={(e) => setKey(e.target.value)} disabled={!rows.length}>
          {rows.map((x, i) => <option key={x.key} value={x.key}>{periodOption(x, i, monthly)}</option>)}
        </select>
      </div>
      <section className="kpis">
        <Card {...card} lead>
          <span>Total paid{r?.current ? `, ${short(r.from)} to today` : ''}</span>
          <b>{val(r?.total)}</b>
          {r && <small>{r.n} {r.n === 1 ? 'payment' : 'payments'} · see list →</small>}
          {change != null && (
            <small>
              {r.current ? `Same days last ${unit}` : `${monthly ? 'Month' : 'Week'} before`} {inr(r.prev_total)} ({change >= 0 ? '+' : '−'}{inr(Math.abs(change))})
            </small>
          )}
        </Card>
        <Card {...card} kind="salary">
          <span>Salaries</span>
          <b>{val(r?.salary)}</b>
          <small>Fixed monthly salaries, founders included</small>
        </Card>
        <Card {...card} kind="other">
          <span>All other expenses</span>
          <b>{val(r?.non_salary)}</b>
          <small>Vendors, advances, site and office costs, reimbursements</small>
        </Card>
      </section>
      <Callout>
        Cash actually paid out of ECOPATH's bank, cash and card accounts, including vendor advances, as recorded in Zoho
        Books. Moving money between ECOPATH's own accounts, loans and refunds are not counted. Payments are often entered
        days late, so recent days read low and will change{latest ? `; the latest payment recorded is dated ${date(latest)}` : ''}.
        Click a card to see the payments.
      </Callout>
      <Source d={d} />
    </>
  );
}

// Top 5 ongoing projects by billing in the last 4 months (ongoing_projects calc). Highlights only;
// a card opens the client's page for the detail.
function OngoingProjects() {
  const nav = useNavigate();
  const d = useData('ongoing_projects');
  const rows = rowsOf(d);
  const tip = d.status === 'ok' ? `${d.data.title}: ${d.data.description}` : '';
  const since = rows[0]?.since;
  return (
    <>
      <h2>Ongoing major projects</h2>
      {d.status === 'loading' && <p className="muted">Loading from Zoho Books…</p>}
      {d.status === 'error' && <p className="bad">Could not load: {d.error}</p>}
      {d.status === 'ok' && !rows.length && <p className="muted">No project has been billed in the last 4 months.</p>}
      <section className="projs">
        {rows.map((r) => (
          <button type="button" key={r.key} className="proj" title={tip} aria-label={`${r.project}: open ${r.customer}`} onClick={() => nav(`/clients/${r.customer_id}`)}>
            <span className="proj-name">{r.project}</span>
            <small>{r.has_project ? r.customer : 'No project set up in Zoho for this client'}</small>
            <dl>
              <dt>Project value</dt><dd>{r.value ? inr(r.value) : '—'}</dd>
              <dt>Billed</dt><dd>{inr(r.billed)}</dd>
              <dt>Received</dt><dd>{inr(r.received)}</dd>
              <dt>Done (billed)</dt><dd>{r.done == null ? '—' : pct(r.done)}</dd>
              <dt>Overdue</dt><dd className={r.overdue > 0 ? 'bad' : 'ok'}>{r.overdue > 0 ? `${inr(r.overdue)} · ${r.overdue_n} ${r.overdue_n === 1 ? 'bill' : 'bills'}` : 'None'}</dd>
            </dl>
            {r.done != null && <div className="bar"><i style={{ width: `${Math.min(100, Math.round(r.done * 100))}%` }} /></div>}
            {r.client_credit > 0 && <small>{inr(r.client_credit)} paid in advance by the client, not yet set against bills in Zoho</small>}
            {r.untagged_n > 0 && <small>{r.untagged_n} of {r.invoices} invoices not tagged to the project in Zoho; counted here by client</small>}
          </button>
        ))}
      </section>
      <Callout>
        Projects billed at least once since {since ? date(since) : 'four months ago'}, up to five, largest by billing in that
        time. Projects fully billed and fully paid are left out, counting advances not yet set against bills and up to 2% short for TDS{rows[0]?.left_out ? ` (now: ${rows[0].left_out})` : ''}. Billed and overdue cover all the project's invoices; drafts and void are left out, and bills not yet sent are
        not overdue. Received is every payment from the client, advances included, when the client has only this project. "Done" is the
        share of project value billed so far: site progress needs Powerplay, which is not connected yet. Click a project
        for the client's invoices, payments and statement.
      </Callout>
      <Source d={d} />
    </>
  );
}

// Non-salary cash out by category, daily or weekly, with the payments behind a category (KAN-4 item 3).
function SpendByCategory() {
  const [view, setView] = useState('daily');
  const [cat, setCat] = useState('');
  const d = useData('spend_by_cat', { view });
  const detail = useData('spend_detail');
  const rows = rowsOf(d);
  const periods = rows[0]?.periods || [];
  const label = (p) => (view === 'weekly' ? `w/c ${short(p.from)}` : weekday(p.from));
  const cols = [{ label: 'Category', v: (r) => r.category }]
    .concat(periods.map((p, i) => ({ label: label(p), v: (r) => (r.periods[i].amount ? full(r.periods[i].amount) : '·'), n: 1 })))
    .concat([{ label: 'Total', v: (r) => full(r.total), n: 1 }]);
  const from = periods[0]?.from || '';
  const to = periods[periods.length - 1]?.to || '';
  return (
    <>
      <h2>Non-salary spending by category</h2>
      <div className="filters">
        <select value={view} onChange={(e) => { setView(e.target.value); setCat(''); }}>
          <option value="daily">Daily, last 7 days</option>
          <option value="weekly">Weekly, last 8 weeks</option>
        </select>
      </div>
      <Table d={d} rowKey={(r) => r.category} onRow={(r) => setCat(r.category === cat ? '' : r.category)} selected={(r) => r.category === cat} cols={cols} empty="No payments recorded in this period." />
      <Source d={d} />
      {cat && (
        <>
          <h3>{cat}: payments</h3>
          <Table
            d={detail}
            prep={(rs) => rs.filter((r) => r.counted && !r.salary && r.category === cat && r.date >= from && r.date <= to)}
            rowKey={(r) => r.txn_id + r.account_id}
            cols={[
              { label: 'Date', v: (r) => date(r.date) },
              { label: 'Paid from', v: (r) => r.account },
              { label: 'Detail', v: (r) => r.detail },
              { label: 'Amount', v: (r) => full(r.amount), n: 1 },
            ]}
          />
        </>
      )}
    </>
  );
}

export default function Overview() {
  const nav = useNavigate();
  const topAr = useData('top_receivables');
  const topAp = useData('top_payables');
  const pl = useData('kpi_pl');
  const cash = useData('kpi_cash');
  const burn = useData('kpi_burn');
  const ledger = useData('kpi_ledger');
  const po = useData('kpi_po');
  const proj = useData('kpi_proj');
  const monthly = useData('monthly');
  const bank = useData('bank');
  const pnl = useData('pnl_ytd');

  return (
    <>
      <CashInBank />
      <CashPaid />
      <OngoingProjects />

      <SpendByCategory />

      <div className="grid2">
        <div>
          <h2>Top 5 clients owing ECOPATH</h2>
          <Table d={topAr} rowKey={(r) => r.id} onRow={(r) => nav(`/clients/${r.id}`)} cols={[
            { label: 'Client', v: (r) => r.name },
            { label: 'Owes', v: (r) => full(r.receivable), n: 1 },
          ]} />
          <Source d={topAr} />
        </div>
        <div>
          <h2>Top 5 vendors ECOPATH owes</h2>
          <Table d={topAp} rowKey={(r) => r.id} onRow={(r) => nav(`/vendors/${r.id}`)} cols={[
            { label: 'Vendor', v: (r) => r.name },
            { label: 'Owed', v: (r) => full(r.payable), n: 1 },
          ]} />
          <Source d={topAp} />
        </div>
      </div>

      <h2>Year to date</h2>
      <section className="kpis">
        <Kpi label="Revenue, FY to date" d={pl} field="revenue" fmt={inr} />
        <Kpi label="Gross margin (as booked)" d={pl} field="gross_margin" fmt={pct} />
        <Kpi label="Net profit / loss" d={pl} field="net" fmt={inr} tone={neg} />
        <Kpi label="Net cash & bank" d={cash} field="cash" fmt={inr} tone={neg} sub={(r) => `Overdraft ${inr(r.od)}`} />
        <Kpi label="Monthly net loss (3-month avg)" d={burn} field="burn" fmt={(v) => (v == null ? '—' : v <= 0 ? 'None, profitable' : inr(v))} sub={(r) => (r.cover ? `${r.cover.toFixed(1)} months of cash` : '')} />
        <Kpi label="Clients owe ECOPATH" d={ledger} field="ar" fmt={inr} sub={(r) => `${r.ar_n} clients`} />
        <Kpi label="ECOPATH owes vendors" d={ledger} field="ap" fmt={inr} sub={(r) => `${r.ap_n} vendors`} />
        <Kpi label="Open purchase orders" d={po} field="open_po" fmt={inr} sub={(r) => `${r.open_po_n} open · ${r.draft_n} drafts`} />
        <Kpi label="Revenue tagged to projects" d={proj} field="coverage" fmt={pct} tone={(v) => (v != null && v < 0.8 ? 'bad' : 'ok')} sub={(r) => `Costs tagged ${pct(r.cost_coverage)}`} />
      </section>

      <Callout>
        Figures are as booked in Zoho Books. Few transactions are tagged to projects, and some direct costs are booked as
        operating expenses, so gross margin is overstated. Most bank accounts have no bank feed.
      </Callout>

      <h2>Income and costs by month</h2>
      <MonthlyChart rows={rowsOf(monthly)} status={monthly.status} />
      <Source d={monthly} />

      <div className="grid2">
        <div>
          <h2>Bank & cash</h2>
          <Table
            d={bank}
            prep={(rows) => rows.filter((r) => r.balance !== 0).sort((a, b) => b.balance - a.balance)}
            rowKey={(r) => r.account}
            cols={[
              { label: 'Account', v: (r) => r.account },
              { label: 'Type', v: (r) => r.type },
              { label: 'Balance', v: (r) => full(r.balance), n: 1, cls: (r) => (r.balance < 0 ? 'bad' : '') },
            ]}
          />
          <Source d={bank} />
        </div>
        <div>
          <h2>Profit & Loss, FY to date</h2>
          <Table
            d={pnl}
            rowKey={(r) => r.id}
            cols={[
              { label: 'Line', v: (r) => r.line, pad: (r) => `${10 + r.depth * 16}px` },
              { label: 'Amount', v: (r) => full(r.amount), n: 1 },
            ]}
          />
          <Source d={pnl} />
        </div>
      </div>
    </>
  );
}
