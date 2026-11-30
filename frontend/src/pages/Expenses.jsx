import { useSearchParams } from 'react-router-dom';
import { useData, rowsOf } from '../lib/api.js';
import { full, date } from '../lib/format.js';
import { Table, Source } from '../components/ui.jsx';

export default function Expenses() {
  const [sp, setSp] = useSearchParams();
  const cat = sp.get('cat') || '';
  const client = sp.get('client') || '';
  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n); };
  const byCat = useData('exp_by_cat');
  const byClient = useData('exp_by_client');
  const expenses = useData('expenses');
  return (
    <>
      <div className="grid2">
        <div>
          <h2>By category</h2>
          <Table d={byCat} rowKey={(r) => r.category} onRow={(r) => set('cat', r.category)} selected={(r) => r.category === cat} cols={[
            { label: 'Category', v: (r) => r.category }, { label: 'Count', v: (r) => String(r.count), n: 1 }, { label: 'Total', v: (r) => full(r.total), n: 1 },
          ]} />
        </div>
        <div>
          <h2>By client</h2>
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
