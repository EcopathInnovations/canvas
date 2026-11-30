import { useData, rowsOf } from '../lib/api.js';
import { inr, full, pct } from '../lib/format.js';
import { Kpi, Table, Source, Callout } from '../components/ui.jsx';
import MonthlyChart from '../components/MonthlyChart.jsx';

const neg = (v) => (v < 0 ? 'bad' : 'ok');

export default function Overview() {
  const pl = useData('kpi_pl');
  const cash = useData('kpi_cash');
  const burn = useData('kpi_burn');
  const ledger = useData('kpi_ledger');
  const po = useData('kpi_po');
  const proj = useData('kpi_proj');
  const monthly = useData('monthly');
  const bank = useData('bank');
  const pnl = useData('pnl_ytd');

  return (
    <>
      <section className="kpis">
        <Kpi label="Revenue, FY to date" d={pl} field="revenue" fmt={inr} />
        <Kpi label="Gross margin (as booked)" d={pl} field="gross_margin" fmt={pct} />
        <Kpi label="Net profit / loss" d={pl} field="net" fmt={inr} tone={neg} />
        <Kpi label="Net cash & bank" d={cash} field="cash" fmt={inr} tone={neg} sub={(r) => `Overdraft ${inr(r.od)}`} />
        <Kpi label="Monthly net loss (3-month avg)" d={burn} field="burn" fmt={(v) => (v == null ? '—' : v <= 0 ? 'None, profitable' : inr(v))} sub={(r) => (r.cover ? `${r.cover.toFixed(1)} months of cash` : '')} />
        <Kpi label="Clients owe ECOPATH" d={ledger} field="ar" fmt={inr} sub={(r) => `${r.ar_n} clients`} />
        <Kpi label="ECOPATH owes vendors" d={ledger} field="ap" fmt={inr} sub={(r) => `${r.ap_n} vendors`} />
        <Kpi label="Open purchase orders" d={po} field="open_po" fmt={inr} sub={(r) => `${r.open_po_n} open · ${r.draft_n} drafts`} />
        <Kpi label="Revenue tagged to projects" d={proj} field="coverage" fmt={pct} tone={(v) => (v != null && v < 0.8 ? 'bad' : 'ok')} sub={(r) => `Costs tagged ${pct(r.cost_coverage)}`} />
      </section>

      <Callout>
        Figures are as booked in Zoho Books. Few transactions are tagged to projects, and some direct costs are booked as
        operating expenses, so gross margin is overstated. Most bank accounts have no bank feed.
      </Callout>

      <h2>Income and costs by month</h2>
      <MonthlyChart rows={rowsOf(monthly)} status={monthly.status} />
      <Source d={monthly} />

      <div className="grid2">
        <div>
          <h2>Bank & cash</h2>
          <Table
            d={bank}
            prep={(rows) => rows.filter((r) => r.balance !== 0).sort((a, b) => b.balance - a.balance)}
            rowKey={(r) => r.account}
            cols={[
              { label: 'Account', v: (r) => r.account },
              { label: 'Type', v: (r) => r.type },
              { label: 'Balance', v: (r) => full(r.balance), n: 1, cls: (r) => (r.balance < 0 ? 'bad' : '') },
            ]}
          />
          <Source d={bank} />
        </div>
        <div>
          <h2>Profit & Loss, FY to date</h2>
          <Table
            d={pnl}
            rowKey={(r) => r.id}
            cols={[
              { label: 'Line', v: (r) => r.line, pad: (r) => `${10 + r.depth * 16}px` },
              { label: 'Amount', v: (r) => full(r.amount), n: 1 },
            ]}
          />
          <Source d={pnl} />
        </div>
      </div>
    </>
  );
}
