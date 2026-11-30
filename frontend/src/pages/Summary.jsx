import { useData, rowsOf } from '../lib/api.js';
import { inr, full, pct } from '../lib/format.js';
import { Kpi, Table, Source, Callout } from '../components/ui.jsx';
import MonthlyChart from '../components/MonthlyChart.jsx';

const neg = (v) => (v < 0 ? 'bad' : 'ok');

// Financial year (1 April start) that contains today, India time.
const fy = () => {
  const [y, m] = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return { start, label: `FY ${start}-${String(start + 1).slice(2)}` };
};
// 'Jun 2026' → is it in the financial year starting April `start`?
const inFy = (label, start) => {
  const d = new Date(`1 ${label}`);
  if (isNaN(d)) return true;
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  return (y === start && m >= 4) || (y === start + 1 && m <= 3);
};

// Year-to-date figures for the current financial year. Eco Path Innovation Pvt Ltd started on
// 10 June 2026, so FY 2026-27 runs from June.
export default function Summary() {
  const { start, label } = fy();
  const pl = useData('kpi_pl');
  const cash = useData('kpi_cash');
  const burn = useData('kpi_burn');
  const ledger = useData('kpi_ledger');
  const po = useData('kpi_po');
  const proj = useData('kpi_proj');
  const monthly = useData('monthly');
  const pnl = useData('pnl_ytd');
  const from = start === 2026 ? '10 June 2026, when Eco Path Innovation Pvt Ltd started' : `1 April ${start}`;

  return (
    <>
      <h2>Summary: {label} to date</h2>
      <p className="muted">Year-to-date figures from {from}, to today. The Monthly Report has the month-by-month cash view.</p>
      <section className="kpis">
        <Kpi label="Revenue, FY to date" d={pl} field="revenue" fmt={inr} />
        <Kpi label="Gross margin (as booked)" d={pl} field="gross_margin" fmt={pct} />
        <Kpi label="Net profit / loss" d={pl} field="net" fmt={inr} tone={neg} />
        <Kpi label="Net cash & bank" d={cash} field="cash" fmt={inr} tone={neg} sub={(r) => `Overdraft ${inr(r.od)} · cash in hand ${inr(r.in_hand)}`} />
        <Kpi label="Monthly net loss (3-month avg)" d={burn} field="burn" fmt={(v) => (v == null ? '—' : v <= 0 ? 'None, profitable' : inr(v))} sub={(r) => (r.cover ? `${r.cover.toFixed(1)} months of cash` : '')} />
        <Kpi label="Clients owe ECOPATH" d={ledger} field="ar" fmt={inr} sub={(r) => `${r.ar_n} clients`} />
        <Kpi label="ECOPATH owes vendors" d={ledger} field="ap" fmt={inr} sub={(r) => `${r.ap_n} vendors`} />
        <Kpi label="Open purchase orders" d={po} field="open_po" fmt={inr} sub={(r) => `${r.open_po_n} open · ${r.draft_n} drafts`} />
        <Kpi label="Revenue tagged to projects" d={proj} field="coverage" fmt={pct} tone={(v) => (v != null && v < 0.8 ? 'bad' : 'ok')} sub={(r) => `Costs tagged ${pct(r.cost_coverage)}`} />
      </section>
      <Callout>
        Revenue, margin and profit are as booked in Zoho Books (accrual: invoices raised and bills booked, whether paid or
        not). Few transactions are tagged to projects, and some direct costs are booked as operating expenses, so gross
        margin is overstated. Cash, receivables, payables and purchase orders are balances as of today.
      </Callout>

      <h2>Income and costs by month, {label}</h2>
      <MonthlyChart rows={rowsOf(monthly).filter((r) => inFy(r.month, start))} status={monthly.status} />
      <Source d={monthly} />

      <h2>Profit & Loss, {label} to date</h2>
      <Table
        d={pnl}
        rowKey={(r) => r.id}
        cols={[
          { label: 'Line', v: (r) => r.line, pad: (r) => `${10 + r.depth * 16}px` },
          { label: 'Amount', v: (r) => full(r.amount), n: 1 },
        ]}
      />
      <Source d={pnl} />
    </>
  );
}
