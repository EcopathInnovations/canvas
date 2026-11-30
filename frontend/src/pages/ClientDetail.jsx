import { Link, useNavigate, useParams } from 'react-router-dom';
import { useData, rowsOf } from '../lib/api.js';
import { full, date, status } from '../lib/format.js';
import { Table, Source } from '../components/ui.jsx';
import { nameMatches } from '../lib/match.js';

const byDate = (a, b) => String(b.date).localeCompare(String(a.date));

export default function ClientDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const summary = useData('client_summary');
  const ledger = useData('client_ledger', { client: id });
  const sorders = useData('sorders');
  const invoices = useData('invoices_all');
  const quotes = useData('quotes');
  const payments = useData('cpayments');
  const expenses = useData('expenses');
  const pos = useData('pos');
  const c = rowsOf(summary).find((r) => r.id === id);
  const mine = (rows) => rows.filter((r) => r.customer_id === id).sort(byDate);

  return (
    <>
      <p><Link to="/clients">← All clients</Link></p>
      <h2>{c ? c.name : '…'}</h2>
      {c && (
        <section className="kpis">
          {[['Quoted', c.quoted], ['Sales orders', c.ordered], ['Invoiced', c.invoiced], ['Received', c.received], ['Owes now', c.outstanding], ['Unused credit', c.credits], ['Expenses booked', c.expenses], ['POs raised', c.po_value]].map(([l, v]) => (
            <div className="kpi" key={l}><span>{l}</span><b>{full(v)}</b></div>
          ))}
        </section>
      )}

      <h3>Statement</h3>
      <p className="muted">Opening balances and credit notes are not included, so this can differ from the ledger balance.</p>
      <Table d={ledger} rowKey={(r) => r.key} cols={[
        { label: 'Date', v: (r) => date(r.date) }, { label: 'Type', v: (r) => r.type }, { label: 'Ref', v: (r) => r.ref },
        { label: 'Invoiced', v: (r) => (r.debit ? full(r.debit) : ''), n: 1 }, { label: 'Received', v: (r) => (r.credit ? full(r.credit) : ''), n: 1 },
        { label: 'Balance', v: (r) => full(r.balance), n: 1 },
      ]} />
      <Source d={ledger} />

      <h3>Sales orders</h3>
      <Table d={sorders} prep={mine} rowKey={(r) => r.salesorder_id} onRow={(r) => nav(`/docs/so/${r.salesorder_id}`)} cols={[
        { label: 'Order', v: (r) => r.number }, { label: 'Date', v: (r) => date(r.date) }, { label: 'Status', v: (r) => status(r.status) },
        { label: 'Total', v: (r) => full(r.total), n: 1 }, { label: 'Invoiced', v: (r) => full(r.invoiced), n: 1 },
      ]} />

      <h3>Invoices</h3>
      <Table d={invoices} prep={mine} rowKey={(r) => r.invoice_id} onRow={(r) => nav(`/docs/inv/${r.invoice_id}`)} cols={[
        { label: 'Invoice', v: (r) => r.number }, { label: 'Date', v: (r) => date(r.date) }, { label: 'Status', v: (r) => status(r.status) },
        { label: 'Total', v: (r) => full(r.total), n: 1 }, { label: 'Balance', v: (r) => full(r.balance), n: 1 },
      ]} />

      <h3>Quotes</h3>
      <Table d={quotes} prep={mine} rowKey={(r) => r.estimate_id} cols={[
        { label: 'Quote', v: (r) => r.number }, { label: 'Date', v: (r) => date(r.date) }, { label: 'Status', v: (r) => status(r.status) }, { label: 'Total', v: (r) => full(r.total), n: 1 },
      ]} />

      <h3>Payments received</h3>
      <Table d={payments} prep={mine} rowKey={(r) => r.payment_id} cols={[
        { label: 'Date', v: (r) => date(r.date) }, { label: 'Payment', v: (r) => r.number }, { label: 'Mode', v: (r) => r.mode },
        { label: 'Amount', v: (r) => full(r.amount), n: 1 }, { label: 'Not yet applied', v: (r) => full(r.unused), n: 1 },
      ]} />

      <h3>Purchase orders for this client</h3>
      <p className="muted">Matched by name on the PO “Customer” field, which is free text.</p>
      <Table d={pos} prep={(rows) => (c ? rows.filter((r) => nameMatches(c.name, r.customer)).sort(byDate) : [])} rowKey={(r) => r.purchaseorder_id} onRow={(r) => nav(`/docs/po/${r.purchaseorder_id}`)} cols={[
        { label: 'PO', v: (r) => r.number }, { label: 'Date', v: (r) => date(r.date) }, { label: 'Vendor', v: (r) => r.vendor },
        { label: 'Status', v: (r) => status(r.status) }, { label: 'Total', v: (r) => full(r.total), n: 1 },
      ]} />

      <h3>Expenses booked to this client</h3>
      <Table d={expenses} prep={mine} rowKey={(r) => r.expense_id} cols={[
        { label: 'Date', v: (r) => date(r.date) }, { label: 'Category', v: (r) => r.category }, { label: 'Description', v: (r) => r.description }, { label: 'Amount', v: (r) => full(r.total), n: 1 },
      ]} />
    </>
  );
}
