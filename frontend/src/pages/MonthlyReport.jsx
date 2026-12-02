import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData, rowsOf } from '../lib/api.js';
import { inr, full, date } from '../lib/format.js';
import { Kpi, Table, Source, Callout } from '../components/ui.jsx';
import { monthName } from '../lib/periods.js';

const mon = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
// Money out shows with a minus so each column reads top to bottom as a cash-flow statement.
const signed = (r, v) => (v ? inr(r.sign * v) : '·');
const tone = (r, v) => (r.kind === 'net' ? (v < 0 ? 'bad' : 'ok') : '');

// Cash in and cash out by month, from bank, cash and card transactions (monthly_report calc).
export default function MonthlyReport() {
  const nav = useNavigate();
  const d = useData('monthly_report');
  const ledger = useData('kpi_ledger');
  const topAr = useData('top_receivables');
  const topAp = useData('top_payables');
  const detail = useData('cashflow_detail');
  const cashBox = useData('cash_in_hand_monthly');
  const cashTxns = useData('cash_12m');
  const [showCash, setShowCash] = useState(false);
  const rows = rowsOf(d);
  const months = rows[0]?.months.map((m) => m.month) || [];
  const [open, setOpen] = useState(() => new Set());
  const [pick, setPick] = useState(''); // selected row key
  const [month, setMonth] = useState(''); // '' = this month
  const cur = month || months[months.length - 1];
  const at = (key) => rows.find((r) => r.key === key)?.months.find((m) => m.month === cur)?.amount ?? null;
  const row = rows.find((r) => r.key === pick);

  const click = (r) => {
    if (r.kind === 'group') {
      const n = new Set(open);
      n.has(r.key) ? n.delete(r.key) : n.add(r.key);
      setOpen(n);
    }
    if (r.kind === 'group' || r.kind === 'line') setPick(r.key === pick ? '' : r.key);
  };
  const hasLines = (g) => rows.some((r) => r.kind === 'line' && r.group === g);
  const label = (r) => (r.kind === 'group' && hasLines(r.key) ? `${open.has(r.key) ? '▾' : '▸'} ${r.label}` : r.label);

  const cols = [{ label: 'Line', v: label, pad: (r) => `${r.kind === 'line' ? 30 : 10}px`, cls: (r) => (r.kind === 'line' ? 'muted' : '') }]
    .concat(months.map((m, i) => ({ label: mon(m), n: 1, v: (r) => signed(r, r.months[i].amount), cls: (r) => tone(r, r.months[i].amount) })))
    .concat([{ label: 'Total', n: 1, v: (r) => signed(r, r.total), cls: (r) => tone(r, r.total) }]);

  const card = (title, key, sub) => {
    const v = at(key);
    return (
      <div className="kpi" title={d.status === 'ok' ? `${d.data.title}: ${d.data.description}` : ''}>
        <span>{title}</span>
        <b className={key.startsWith('net') ? (v < 0 ? 'bad' : 'ok') : ''}>{d.status === 'loading' ? '…' : v == null ? '—' : inr(v)}</b>
        {sub && <small>{sub}</small>}
      </div>
    );
  };

  return (
    <>
      <h2>Monthly Report</h2>
      <div className="filters">
        <select value={month} onChange={(e) => setMonth(e.target.value)} disabled={!months.length}>
          <option value="">{months.length ? `${monthName(months[months.length - 1])} (this month)` : 'This month'}</option>
          {months.slice(0, -1).reverse().map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
        </select>
      </div>
      <section className="kpis">
        {card('Received from clients', 'clients', 'Payments received, not invoiced')}
        {card('Salaries', 'salary')}
        {card('Reimbursements', 'reimb')}
        {card('Vendor payments', 'vendor', 'Against bills and advances')}
        {card('Other expenses', 'other_exp')}
        {card('Total paid out', 'total_out')}
        {card('Net cash from operations', 'net_operating', 'Money in less paid out')}
      </section>

      <h3>By month, since June 2026</h3>
      <Table
        d={d}
        prep={(rs) => rs.filter((r) => r.kind !== 'line' || open.has(r.group)).map((r) => ({ ...r, depth: r.kind === 'line' ? 1 : 0 }))}
        rowKey={(r) => r.key}
        onRow={click}
        selected={(r) => r.key === pick}
        cols={cols}
      />
      <Callout>
        Cash basis: money actually received into and paid out of ECOPATH's bank, cash and card accounts, by the date
        recorded in Zoho Books. "Received from clients" is payments collected, not amounts invoiced. Paid out follows the
        same definitions as the Overview: salaries are fixed monthly salaries, and reimbursements, allowances and EMIs
        are expenses. Months start at June 2026, when Eco Path Innovation Pvt Ltd took over from the LLP. Transfers between ECOPATH's own accounts and opening-balance entries are left out; capital, loans
        and refunds to clients are shown at the bottom, apart from operations. Most bank accounts have no bank feed and
        payments are often entered late, so recent months can change. Click a line to see its transactions for the month
        picked above; click a group to open its breakdown.
      </Callout>
      <Source d={d} />

      {row && (
        <>
          <h3>{row.label}: {monthName(cur)}</h3>
          <Table
            d={detail}
            prep={(rs) => rs.filter((t) => (row.kind === 'group' ? t.group === row.group : t.group === row.group && t.label === row.label) && t.date.startsWith(cur.slice(0, 7)))}
            rowKey={(t) => t.txn_id + t.account_id}
            empty="No transactions in this period."
            cols={[
              { label: 'Date', v: (t) => date(t.date) },
              { label: 'Line', v: (t) => t.label },
              { label: 'Detail', v: (t) => t.detail },
              { label: 'Account', v: (t) => t.account },
              { label: 'Amount', v: (t) => full(t.sign * t.amount), n: 1 },
            ]}
          />
          <Source d={detail} />
        </>
      )}

      <h3>Cash in hand</h3>
      <Table
        d={cashBox}
        rowKey={(r) => r.key}
        onRow={() => setShowCash(!showCash)}
        selected={() => showCash}
        prep={(rs) => rs.map((r) => ({ ...r, depth: r.kind === 'line' ? 1 : 0 }))}
        cols={[{ label: 'Line', v: (r) => r.label, pad: (r) => `${r.kind === 'line' ? 30 : 10}px`, cls: (r) => (r.kind === 'line' ? 'muted' : '') }]
          .concat(months.map((m, i) => ({ label: mon(m), n: 1, v: (r) => (r.kind === 'net' ? inr(r.months[i]?.amount) : signed(r, r.months[i]?.amount)), cls: (r) => tone(r, r.months[i]?.amount) })))
          .concat([{ label: 'Now', n: 1, v: (r) => (r.kind === 'net' ? inr(r.total) : ''), cls: (r) => tone(r, r.total) }])}
      />
      <Callout>
        Cash received and paid by hand, as entered in Zoho Books against Petty Cash (and any other cash account; Undeposited
        Funds is left out, as it holds cheques and payments waiting to be banked). Cash paid out here is already part of
        "Paid out" above; money moved between cash and the bank is not, as it stays within ECOPATH. Month-end balances
        are worked back from today's balance, so they are only as complete as the cash entries in Zoho. Click the table to
        see {monthName(cur)}'s cash entries.
      </Callout>
      <Source d={cashBox} />
      {showCash && (
        <Table
          d={cashTxns}
          prep={(rs) => rs.filter((t) => t.account_type === 'cash' && !/undeposited/i.test(t.account) && t.date.startsWith(cur.slice(0, 7))).sort((a, b) => b.date.localeCompare(a.date))}
          rowKey={(t) => t.txn_id + t.account_id}
          empty="No cash entries this month."
          cols={[
            { label: 'Date', v: (t) => date(t.date) },
            { label: 'Type', v: (t) => t.type_label },
            { label: 'Detail', v: (t) => t.payee || t.description || t.offset },
            { label: 'Account', v: (t) => t.account },
            { label: 'Amount', v: (t) => full(t.out ? -t.amount : t.amount), n: 1 },
          ]}
        />
      )}

      <h3>Still to come in and still to pay, as of today</h3>
      <section className="kpis">
        <Kpi label="Trade receivables: clients owe ECOPATH" d={ledger} field="ar" fmt={inr} sub={(r) => `${r.ar_n} clients · invoiced, not yet received`} />
        <Kpi label="Trade payables: ECOPATH owes vendors" d={ledger} field="ap" fmt={inr} sub={(r) => `${r.ap_n} vendors · billed, not yet paid`} />
      </section>
      <Callout>
        These are not in the money-in and paid-out lines above. An invoice counts as money in only when the client's
        payment reaches an ECOPATH account; a vendor bill counts as paid out only when it is paid. Until then they sit
        here, from the client and vendor ledgers in Zoho Books.
      </Callout>
      <Source d={ledger} />
      <div className="grid2">
        <div>
          <h3>Largest receivables</h3>
          <Table d={topAr} rowKey={(r) => r.id} onRow={(r) => nav(`/clients/${r.id}`)} cols={[
            { label: 'Client', v: (r) => r.name },
            { label: 'Owes', v: (r) => full(r.receivable), n: 1 },
          ]} />
        </div>
        <div>
          <h3>Largest payables</h3>
          <Table d={topAp} rowKey={(r) => r.id} onRow={(r) => nav(`/vendors/${r.id}`)} cols={[
            { label: 'Vendor', v: (r) => r.name },
            { label: 'Owed', v: (r) => full(r.payable), n: 1 },
          ]} />
        </div>
      </div>
    </>
  );
}
