import { useNavigate } from 'react-router-dom';
import { useData } from '../lib/api.js';
import { full, date, status, daysPast } from '../lib/format.js';
import { Table, Source } from '../components/ui.jsx';

const byDate = (a, b) => String(b.date).localeCompare(String(a.date));

export default function Purchases() {
  const nav = useNavigate();
  const vendors = useData('vendor_summary');
  const pos = useData('pos');
  const bills = useData('bills');
  return (
    <>
      <h2>Vendors</h2>
      <Table d={vendors} rowKey={(r) => r.id} onRow={(r) => nav(`/vendors/${r.id}`)} cols={[
        { label: 'Vendor', v: (r) => r.name }, { label: 'PO value', v: (r) => full(r.po_value), n: 1 }, { label: 'Open POs', v: (r) => String(r.open_po), n: 1 },
        { label: 'Billed', v: (r) => full(r.billed), n: 1 }, { label: 'Paid', v: (r) => full(r.paid), n: 1 }, { label: 'ECOPATH owes', v: (r) => full(r.outstanding), n: 1 },
      ]} />
      <Source d={vendors} />

      <h2>Unpaid bills</h2>
      <Table d={bills} rowKey={(r) => r.bill_id}
        prep={(rows) => rows.filter((r) => r.balance > 0 && r.status !== 'draft' && r.status !== 'void').sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))}
        cols={[
          { label: 'Bill', v: (r) => r.number }, { label: 'Vendor', v: (r) => r.vendor }, { label: 'Due', v: (r) => date(r.due_date) },
          { label: 'Overdue', v: (r) => { const d = daysPast(r.due_date); return d > 0 ? `${d} days` : 'Not yet due'; } },
          { label: 'Balance', v: (r) => full(r.balance), n: 1 },
        ]} />
      <Source d={bills} />

      <h2>Purchase orders</h2>
      <Table d={pos} rowKey={(r) => r.purchaseorder_id} onRow={(r) => nav(`/docs/po/${r.purchaseorder_id}`)} prep={(rows) => rows.sort(byDate)} cols={[
        { label: 'PO', v: (r) => r.number }, { label: 'Date', v: (r) => date(r.date) }, { label: 'Vendor', v: (r) => r.vendor }, { label: 'For client', v: (r) => r.customer },
        { label: 'Status', v: (r) => status(r.status) }, { label: 'Billed', v: (r) => status(r.billed) }, { label: 'Total', v: (r) => full(r.total), n: 1 },
      ]} />
      <Source d={pos} />
    </>
  );
}
