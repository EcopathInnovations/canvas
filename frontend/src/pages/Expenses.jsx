import { useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useData, rowsOf } from '../lib/api.js';
import { full, inr, date } from '../lib/format.js';
import { Table, Source, Callout } from '../components/ui.jsx';
import { periodName, periodOption } from '../lib/periods.js';

const KINDS = { '': 'All payments', salary: 'Salaries only', other: 'All other expenses' };
const PAID = { '': 'From any account', cash: 'Paid in cash', bank: 'Paid from bank or card' };
// Same rule as backend isCashInHand: cash accounts, but not Undeposited Funds.
const inCash = (r) => r.account_type === 'cash' && !/undeposited/i.test(r.account || '');

// Every payment behind the Overview's "Cash paid" cards (spend_periods / spend_detail).
// Opened from the Overview with ?pview=daily|weekly|monthly&pfrom=<period start>&pkind=salary|other&ppaid=cash|bank#cash-paid.
function CashPaidOut({ sp, set }) {
  const { hash } = useLocation();
  const view = ['daily', 'monthly'].includes(sp.get('pview')) ? sp.get('pview') : 'weekly';
  const kind = KINDS[sp.get('pkind') || ''] ? sp.get('pkind') || '' : '';
  const paidFrom = PAID[sp.get('ppaid') || ''] ? sp.get('ppaid') || '' : '';
  const periods = useData('spend_periods', { view });
  const detail = useData('spend_detail');
  const rows = rowsOf(periods);
  const p = rows.find((x) => x.key === sp.get('pfrom')) || rows[0];
  const shown = (r) => r.counted && p && r.date >= p.from && r.date <= p.to && (!kind || (kind === 'salary') === r.salary) && (!paidFrom || (paidFrom === 'cash') === inCash(r));
  const picked = rowsOf(detail).filter(shown);
  const total = picked.reduce((s, r) => s + r.amount, 0);
  useEffect(() => {
    if (hash === '#cash-paid' && detail.status === 'ok') document.getElementById('cash-paid')?.scrollIntoView({ block: 'start' });
  }, [hash, detail.status]);
  return (
    <section id="cash-paid">
      <h2>Cash paid out{p ? `, ${periodName(p, view)}` : ''}</h2>
      <div className="filters">
        <select value={view} onChange={(e) => set({ pview: e.target.value, pfrom: '' })}>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
        <select value={p?.key || ''} onChange={(e) => set({ pfrom: e.target.value })} disabled={!rows.length}>
          {rows.map((x, i) => <option key={x.key} value={x.key}>{periodOption(x, i, view)}</option>)}
        </select>
        <select value={kind} onChange={(e) => set({ pkind: e.target.value })}>
          {Object.entries(KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <select value={paidFrom} onChange={(e) => set({ ppaid: e.target.value })}>
          {Object.entries(PAID).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </div>
      {detail.status === 'ok' && p && (
        <p className="source">{picked.length} {picked.length === 1 ? 'payment' : 'payments'} · {inr(total)}{p.current ? ', to today' : ''}</p>
      )}
      <Table
        d={detail}
        prep={(rs) => rs.filter(shown)}
        rowKey={(r) => r.txn_id + r.account_id}
        empty="No payments recorded in this period."
        cols={[
          { label: 'Date', v: (r) => date(r.date) },
          { label: 'Category', v: (r) => r.category },
          { label: 'Detail', v: (r) => r.detail },
          { label: 'Paid from', v: (r) => r.account },
          { label: 'Amount', v: (r) => full(r.amount), n: 1 },
        ]}
      />
      <Callout>
        Cash actually paid out of ECOPATH's bank, cash and card accounts, the same figures as the Overview. Transfers between
        ECOPATH's own accounts, loans and refunds are left out. The expense records further down are a different list:
        expenses as entered in Zoho, by category and client.
      </Callout>
      <Source d={detail} />
    </section>
  );
}

export default function Expenses() {
  const [sp, setSp] = useSearchParams();
  const cat = sp.get('cat') || '';
  const client = sp.get('client') || '';
  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n); };
  // Several at once. Changing a filter drops the #cash-paid anchor, so the page doesn't jump back.
  const setMany = (o) => { const n = new URLSearchParams(sp); Object.entries(o).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); setSp(n); };
  const byCat = useData('exp_by_cat');
  const byClient = useData('exp_by_client');
  const expenses = useData('expenses');
  return (
    <>
      <CashPaidOut sp={sp} set={setMany} />
      <h2>Expense records in Zoho</h2>
      <div className="grid2">
        <div>
          <h3>By category</h3>
          <Table d={byCat} rowKey={(r) => r.category} onRow={(r) => set('cat', r.category)} selected={(r) => r.category === cat} cols={[
            { label: 'Category', v: (r) => r.category }, { label: 'Count', v: (r) => String(r.count), n: 1 }, { label: 'Total', v: (r) => full(r.total), n: 1 },
          ]} />
        </div>
        <div>
          <h3>By client</h3>
          <Table d={byClient} rowKey={(r) => r.client} onRow={(r) => set('client', r.client)} selected={(r) => r.client === client} cols={[
            { label: 'Client', v: (r) => r.client }, { label: 'Count', v: (r) => String(r.count), n: 1 }, { label: 'Total', v: (r) => full(r.total), n: 1 },
          ]} />
        </div>
      </div>
      <h2>Expenses</h2>
      <div className="filters">
        <select value={cat} onChange={(e) => set('cat', e.target.value)}>
          <option value="">All categories</option>
          {rowsOf(byCat).map((r) => <option key={r.category}>{r.category}</option>)}
        </select>
        <select value={client} onChange={(e) => set('client', e.target.value)}>
          <option value="">All clients</option>
          {rowsOf(byClient).map((r) => <option key={r.client}>{r.client}</option>)}
        </select>
      </div>
      <Table d={expenses} rowKey={(r) => r.expense_id}
        prep={(rows) => rows.filter((r) => (!client || (r.customer || '(no client)') === client) && (!cat || (r.category || '(no category)') === cat)).sort((a, b) => String(b.date).localeCompare(String(a.date)))}
        cols={[
          { label: 'Date', v: (r) => date(r.date) }, { label: 'Category', v: (r) => r.category }, { label: 'Description', v: (r) => r.description },
          { label: 'Client', v: (r) => r.customer }, { label: 'Paid through', v: (r) => r.paid_through }, { label: 'Amount', v: (r) => full(r.total), n: 1 },
        ]} />
      <Source d={expenses} />
    </>
  );
}
