import { useNavigate, useParams } from 'react-router-dom';
import { useData, rowsOf } from '../lib/api.js';
import { full, num, date, status } from '../lib/format.js';
import { Table, Source } from '../components/ui.jsx';

const kinds = {
  po: { source: 'po_detail', param: 'po_id', title: 'Purchase order', head: [['Vendor', 'vendor'], ['For client', 'for_client'], ['Date', 'date', date], ['Status', 'status', status], ['Receipt', 'received_status', status], ['Billing', 'billed_status', status], ['Total', 'po_total', full]],
    cols: [{ label: 'Qty', v: (r) => num(r.qty), n: 1 }, { label: 'Received', v: (r) => num(r.received), n: 1 }, { label: 'Billed', v: (r) => num(r.billed), n: 1 }] },
  so: { source: 'so_detail', param: 'so_id', title: 'Sales order', head: [['Client', 'customer'], ['Client PO ref', 'reference'], ['Date', 'date', date], ['Status', 'status', status], ['Invoicing', 'invoiced_status', status], ['Total', 'so_total', full]],
    cols: [{ label: 'Qty', v: (r) => num(r.qty), n: 1 }, { label: 'Invoiced', v: (r) => num(r.invoiced), n: 1 }] },
  inv: { source: 'inv_detail', param: 'inv_id', title: 'Invoice', head: [['Client', 'customer'], ['Project', 'project'], ['Date', 'date', date], ['Due', 'due_date', date], ['Status', 'status', status], ['Total', 'inv_total', full], ['Balance', 'balance', full]],
    cols: [{ label: 'Qty', v: (r) => num(r.qty), n: 1 }] },
};

export default function DocDetail() {
  const { type, id } = useParams();
  const nav = useNavigate();
  const k = kinds[type] || kinds.inv;
  const d = useData(k.source, { [k.param]: id });
  const h = rowsOf(d)[0];
  return (
    <>
      <p><button className="link" onClick={() => nav(-1)}>← Back</button></p>
      <h2>{k.title} {h ? h.number : ''}</h2>
      {h && <p className="meta">{k.head.map(([l, f, fmt]) => <span key={f}>{l}: <b>{fmt ? fmt(h[f]) : h[f] || '—'}</b></span>)}</p>}
      <Table d={d} prep={(rows) => rows.filter((r) => r.line > 0)} rowKey={(r) => r.line} empty="No line items." cols={[
        { label: 'Item', v: (r) => r.item + (r.description ? ' — ' + r.description : '') }, { label: 'Unit', v: (r) => r.unit },
        ...k.cols, { label: 'Rate', v: (r) => full(r.rate), n: 1 }, { label: 'Amount', v: (r) => full(r.amount), n: 1 },
      ]} />
      <Source d={d} />
    </>
  );
}
