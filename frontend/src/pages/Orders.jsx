import { useNavigate } from 'react-router-dom';
import { useData } from '../lib/api.js';
import { full, date, status, daysPast } from '../lib/format.js';
import { Table, Source } from '../components/ui.jsx';

const byDate = (a, b) => String(b.date).localeCompare(String(a.date));
const overdue = (r) => { const d = daysPast(r.due_date); return d != null && d > 0 ? `${d} days` : 'Not yet due'; };
const overdueCls = (r) => { const d = daysPast(r.due_date); return d != null && d > 30 ? 'bad' : ''; };

export default function Orders() {
  const nav = useNavigate();
  const unpaid = useData('invoices');
  const sorders = useData('sorders');
  const all = useData('invoices_all');
  const quotes = useData('quotes');
  return (
    <>
      <h2>Unpaid invoices</h2>
      <Table d={unpaid} rowKey={(r) => r.invoice_id} onRow={(r) => nav(`/docs/inv/${r.invoice_id}`)}
        prep={(rows) => rows.filter((r) => r.balance > 0 && r.status !== 'draft' && r.status !== 'void').sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))}
        cols={[
          { label: 'Invoice', v: (r) => r.number }, { label: 'Client', v: (r) => r.customer }, { label: 'Due', v: (r) => date(r.due_date) },
          { label: 'Overdue', v: overdue, cls: overdueCls }, { label: 'Balance', v: (r) => full(r.balance), n: 1 },
        ]} />
      <Source d={unpaid} />

      <h2>Sales orders / PIs</h2>
      <Table d={sorders} rowKey={(r) => r.salesorder_id} onRow={(r) => nav(`/docs/so/${r.salesorder_id}`)} prep={(rows) => rows.sort(byDate)} cols={[
        { label: 'Order', v: (r) => r.number }, { label: 'Client PO ref', v: (r) => r.reference }, { label: 'Client', v: (r) => r.customer },
        { label: 'Date', v: (r) => date(r.date) }, { label: 'Status', v: (r) => status(r.status) }, { label: 'Invoicing', v: (r) => status(r.invoiced_status) },
        { label: 'Total', v: (r) => full(r.total), n: 1 }, { label: 'Invoiced', v: (r) => full(r.invoiced), n: 1 },
      ]} />
      <Source d={sorders} />

      <h2>All invoices</h2>
      <Table d={all} rowKey={(r) => r.invoice_id} onRow={(r) => nav(`/docs/inv/${r.invoice_id}`)} prep={(rows) => rows.sort(byDate)} cols={[
        { label: 'Invoice', v: (r) => r.number }, { label: 'Client', v: (r) => r.customer }, { label: 'Project', v: (r) => r.project },
        { label: 'Date', v: (r) => date(r.date) }, { label: 'Status', v: (r) => status(r.status) },
        { label: 'Total', v: (r) => full(r.total), n: 1 }, { label: 'Balance', v: (r) => full(r.balance), n: 1 },
      ]} />
      <Source d={all} />

      <h2>Quotes</h2>
      <Table d={quotes} rowKey={(r) => r.estimate_id} prep={(rows) => rows.sort(byDate)} cols={[
        { label: 'Quote', v: (r) => r.number }, { label: 'Client', v: (r) => r.customer }, { label: 'Date', v: (r) => date(r.date) },
        { label: 'Status', v: (r) => status(r.status) }, { label: 'Total', v: (r) => full(r.total), n: 1 },
      ]} />
      <Source d={quotes} />
    </>
  );
}
