import { useNavigate } from 'react-router-dom';
import { useData } from '../lib/api.js';
import { full, pct } from '../lib/format.js';
import { Table, Source, Kpi, Callout } from '../components/ui.jsx';

export default function Clients() {
  const nav = useNavigate();
  const clients = useData('client_summary');
  const projects = useData('projects');
  const proj = useData('kpi_proj');
  const summary = useData('project_summary');
  return (
    <>
      <h2>Clients</h2>
      <p className="muted">Pick a client to see their orders, invoices, payments, POs and expenses.</p>
      <Table
        d={clients}
        rowKey={(r) => r.id}
        onRow={(r) => nav(`/clients/${r.id}`)}
        cols={[
          { label: 'Client', v: (r) => r.name },
          { label: 'Quoted', v: (r) => full(r.quoted), n: 1 },
          { label: 'Sales orders', v: (r) => full(r.ordered), n: 1 },
          { label: 'Invoiced', v: (r) => full(r.invoiced), n: 1 },
          { label: 'Received', v: (r) => full(r.received), n: 1 },
          { label: 'Owes now', v: (r) => full(r.outstanding), n: 1 },
          { label: 'POs raised', v: (r) => full(r.po_value), n: 1 },
        ]}
      />
      <Source d={clients} />

      <h2>Projects</h2>
      <section className="kpis">
        <Kpi label="Revenue tagged to projects" d={proj} field="coverage" fmt={pct} />
        <Kpi label="Costs tagged to projects" d={proj} field="cost_coverage" fmt={pct} />
      </section>
      <Table
        d={projects}
        rowKey={(r) => r.project_id}
        prep={(rows) => rows.sort((a, b) => b.contract_value - a.contract_value)}
        cols={[
          { label: 'Project', v: (r) => r.project },
          { label: 'Client', v: (r) => r.customer },
          { label: 'Value', v: (r) => full(r.contract_value), n: 1 },
          { label: 'Income FY', v: (r) => full(r.income), n: 1 },
          { label: 'Costs FY', v: (r) => full(r.cogs + r.expense), n: 1 },
          { label: 'Profit FY', v: (r) => full(r.profit), n: 1, cls: (r) => (r.profit < 0 ? 'bad' : '') },
        ]}
      />
      <Source d={projects} />

      <h3>Billing and costs by project, FY to date</h3>
      <Table
        d={summary}
        rowKey={(r) => r.project_id || 'untagged'}
        onRow={(r) => r.customer_id && nav(`/clients/${r.customer_id}`)}
        cols={[
          { label: 'Project', v: (r) => r.project, cls: (r) => (r.tagged ? '' : 'muted') },
          { label: 'Client', v: (r) => r.customer },
          { label: 'Contract value', v: (r) => (r.tagged ? full(r.contract_value) : ''), n: 1 },
          { label: 'Invoiced FY', v: (r) => full(r.invoiced), n: 1 },
          { label: 'Client owes', v: (r) => full(r.receivable), n: 1 },
          { label: 'Costs booked FY', v: (r) => full(r.costs), n: 1 },
        ]}
      />
      <Callout>
        Costs are vendor bills, expenses and journals tagged to the project in Zoho, as booked; vendor payments are not
        tagged to projects, so cash paid per project is not available. Most entries are not tagged yet, so the last row
        holds the rest and the columns add up to the company totals.
      </Callout>
      <Source d={summary} />
    </>
  );
}
