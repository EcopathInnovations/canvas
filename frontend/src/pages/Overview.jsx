import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData, rowsOf } from '../lib/api.js';
import { inr, full, pct, date } from '../lib/format.js';
import { Table, Source, Callout } from '../components/ui.jsx';
import { short, periodOption } from '../lib/periods.js';


// Cash in the bank and in hand: the three bank accounts the founders watch plus cash in hand (cash_in_bank calc).
function CashInBank() {
  const d = useData('cash_in_bank');
  const rows = rowsOf(d);
  const missing = rows.filter((r) => r.key !== 'total' && !r.found);
  const tip = d.status === 'ok' ? `${d.data.title}: ${d.data.description}` : '';
  return (
    <>
      <h2>Cash in the bank and in hand</h2>
      <section className="kpis hero">
        {(rows.length ? [rows[rows.length - 1], ...rows.slice(0, -1)] : [{ key: 'total', label: 'Total' }]).map((r) => (
          <div className={`kpi${r.key === 'total' ? ' lead' : ''}`} key={r.key} title={tip}>
            <span>{r.label}</span>
            <b className={r.balance < 0 ? 'bad' : ''}>{d.status === 'loading' ? '…' : d.status === 'error' ? '—' : r.key !== 'total' && !r.found ? 'Not found' : inr(r.balance)}</b>
            <small>{r.key === 'total' ? 'Net of the overdraft, cash included' : r.account}</small>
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
    if (kind === 'cash') q.set('ppaid', 'cash');
    else if (kind) q.set('pkind', kind);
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
      <section className="kpis row4">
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
        <Card {...card} kind="cash">
          <span>Paid in cash</span>
          <b>{val(r?.cash)}</b>
          <small>Part of the total, paid from cash in hand (Petty Cash)</small>
        </Card>
      </section>
      <Callout>
        Cash actually paid out of ECOPATH's bank, cash and card accounts, including vendor advances, as recorded in Zoho
        Books. Payments made in cash count once they are entered against Petty Cash in Zoho. Moving money between ECOPATH's own accounts, loans and refunds are not counted. Payments are often entered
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

export default function Overview() {
  const nav = useNavigate();
  const topAr = useData('top_receivables');
  const topAp = useData('top_payables');
  const bank = useData('bank');

  return (
    <>
      <CashInBank />
      <CashPaid />
      <OngoingProjects />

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
    </>
  );
}
