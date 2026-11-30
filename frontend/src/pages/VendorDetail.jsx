import { Link, useNavigate, useParams } from 'react-router-dom';
import { useData, rowsOf } from '../lib/api.js';
import { full, date, status } from '../lib/format.js';
import { Table, Source } from '../components/ui.jsx';

export default function VendorDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const summary = useData('vendor_summary');
  const ledger = useData('vendor_ledger', { vendor: id });
  const pos = useData('pos');
  const v = rowsOf(summary).find((r) => r.id === id);
  return (
    <>
      <p><Link to="/purchases">← All vendors</Link></p>
      <h2>{v ? v.name : '…'}</h2>
      {v && (
        <section className="kpis">
          {[['PO value', full(v.po_value)], ['Open POs', String(v.open_po)], ['Billed', full(v.billed)], ['Paid', full(v.paid)], ['ECOPATH owes', full(v.outstanding)]].map(([l, x]) => (
            <div className="kpi" key={l}><span>{l}</span><b>{x}</b></div>
          ))}
        </section>
      )}
      <h3>Statement</h3>
      <p className="muted">Opening balances and vendor credits are not included.</p>
      <Table d={ledger} rowKey={(r) => r.key} cols={[
        { label: 'Date', v: (r) => date(r.date) }, { label: 'Type', v: (r) => r.type }, { label: 'Ref', v: (r) => r.ref },
        { label: 'Billed', v: (r) => (r.billed ? full(r.billed) : ''), n: 1 }, { label: 'Paid', v: (r) => (r.paid ? full(r.paid) : ''), n: 1 },
        { label: 'Balance owed', v: (r) => full(r.balance), n: 1 },
      ]} />
      <Source d={ledger} />
      <h3>Purchase orders</h3>
      <Table d={pos} rowKey={(r) => r.purchaseorder_id} onRow={(r) => nav(`/docs/po/${r.purchaseorder_id}`)}
        prep={(rows) => rows.filter((r) => r.vendor_id === id).sort((a, b) => String(b.date).localeCompare(String(a.date)))}
        cols={[
          { label: 'PO', v: (r) => r.number }, { label: 'Date', v: (r) => date(r.date) }, { label: 'For client', v: (r) => r.customer },
          { label: 'Status', v: (r) => status(r.status) }, { label: 'Total', v: (r) => full(r.total), n: 1 },
        ]} />
    </>
  );
}
