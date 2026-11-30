const O_I = ecf.inr, O_P = ecf.pct;
const O_tone = (v) => v < 0 ? 'bad' : 'ok';
dash.draw('t-rev', ecKpi('kpi_pl', 'revenue', O_I));
dash.draw('t-net', ecKpi('kpi_pl', 'net_abs', O_I));
dash.draw('t-word', (el) => { const k = dash.data('kpi_pl'); const r = k.status === 'ok' && Array.isArray(k.data) && k.data[0]; el.textContent = r ? (r.net < 0 ? 'loss' : 'profit') : '—'; });
dash.draw('t-cash', ecKpi('kpi_cash', 'cash', O_I));
dash.draw('t-ar', ecKpi('kpi_ledger', 'ar', O_I));
dash.draw('t-ap', ecKpi('kpi_ledger', 'ap', O_I));
dash.draw('k-revenue', ecKpi('kpi_pl', 'revenue', O_I));
dash.draw('k-gm', ecKpi('kpi_pl', 'gross_margin', O_P));
dash.draw('k-net', ecKpi('kpi_pl', 'net', O_I, O_tone));
dash.draw('k-oi', ecKpi('kpi_pl', 'other_income', O_I));
dash.draw('k-cash', ecKpi('kpi_cash', 'cash', O_I, O_tone));
dash.draw('k-od', ecKpi('kpi_cash', 'od', O_I));
dash.draw('k-burn', ecKpi('kpi_burn', 'burn', (v) => v == null ? '—' : (v <= 0 ? 'None, profitable' : O_I(v))));
dash.draw('k-cover', ecKpi('kpi_burn', 'cover', (v) => v == null ? '—' : v.toFixed(1)));
dash.draw('k-ar', ecKpi('kpi_ledger', 'ar', O_I));
dash.draw('k-arn', ecKpi('kpi_ledger', 'ar_n', (v) => String(v)));
dash.draw('k-ap', ecKpi('kpi_ledger', 'ap', O_I));
dash.draw('k-apn', ecKpi('kpi_ledger', 'ap_n', (v) => String(v)));
dash.draw('k-po', ecKpi('kpi_po', 'open_po', O_I));
dash.draw('k-pon', ecKpi('kpi_po', 'open_po_n', (v) => String(v)));
dash.draw('k-pod', ecKpi('kpi_po', 'draft_n', (v) => String(v)));
dash.draw('k-cov', ecKpi('kpi_proj', 'coverage', O_P, (v) => v != null && v < 0.8 ? 'bad' : 'ok'));
dash.draw('k-ccov', ecKpi('kpi_proj', 'cost_coverage', O_P));
dash.draw('p-cov', ecKpi('kpi_proj', 'coverage', O_P));
dash.draw('p-ccov', ecKpi('kpi_proj', 'cost_coverage', O_P));
dash.draw('sw', (el) => { el.style.background = dash.colors[Number(el.dataset.i) || 0]; });
dash.draw('bank-rows', (el) => ecTable(el, 'bank', (rows) => rows.filter((r) => r.balance !== 0).sort((a, b) => b.balance - a.balance), [{v: (r) => r.account}, {v: (r) => r.type}, {v: (r) => ecf.full(r.balance), n: 1, cls: (r) => r.balance < 0 ? 'ec-bad' : ''}], {key: (r) => r.account}));
dash.draw('pnl-rows', (el) => ecTable(el, 'pnl_ytd', (rows) => rows, [{v: (r) => r.line, pad: (r) => (10 + r.depth * 16) + 'px'}, {v: (r) => ecf.full(r.amount), n: 1}], {key: (r) => r.id}));
dash.draw('monthly', (el) => {
  const d = dash.data('monthly');
  if (d.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  el.replaceChildren();
  if (d.status === 'error') { el.textContent = 'Monthly figures could not be loaded from Zoho Books.'; return; }
  const rows = (d.status === 'ok' && Array.isArray(d.data)) ? d.data : [];
  if (!rows.length) { el.textContent = '—'; return; }
  const W = Math.max(280, el.clientWidth || 600), H = 280, m = {t: 12, r: 8, b: 28, l: 70};
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Monthly income and costs as booked in Zoho Books');
  const x0 = d3.scaleBand().domain(rows.map((r) => r.month)).range([m.l, W - m.r]).padding(0.22);
  const x1 = d3.scaleBand().domain(['income', 'costs']).range([0, x0.bandwidth()]).padding(0.08);
  const max = d3.max(rows, (r) => Math.max(r.income, r.costs)) || 1;
  const y = d3.scaleLinear().domain([0, max]).nice().range([H - m.b, m.t]);
  svg.append('g').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (v) => y(v)).attr('y2', (v) => y(v)).style('stroke', 'var(--cds-chart-grid)');
  const ya = svg.append('g').attr('transform', 'translate(' + (m.l - 6) + ',0)').call(d3.axisLeft(y).ticks(5).tickFormat((v) => O_I(v)).tickSize(0)); ya.select('.domain').remove();
  const step = Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor((W - m.l) / 56))));
  const xa = svg.append('g').attr('transform', 'translate(0,' + (H - m.b) + ')').call(d3.axisBottom(x0).tickSize(0).tickPadding(8).tickFormat((v, i) => i % step ? '' : String(v).replace(' 20', ' ’'))); xa.select('.domain').style('stroke', 'var(--cds-chart-axis)');
  const tip = document.createElement('div'); tip.className = 'ec-tip'; tip.hidden = true; el.append(tip);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r) => 'translate(' + x0(r.month) + ',0)');
  g.selectAll('rect.bar').data((r) => [{k: 'income', v: r.income}, {k: 'costs', v: r.costs}]).join('rect').attr('class', 'bar').attr('x', (q) => x1(q.k)).attr('width', x1.bandwidth()).attr('y', (q) => y(Math.max(0, q.v))).attr('height', (q) => Math.max(0, y(0) - y(Math.max(0, q.v)))).style('fill', (q) => q.k === 'income' ? dash.colors[0] : dash.colors[1]);
  g.append('rect').attr('x', 0).attr('width', x0.bandwidth()).attr('y', m.t).attr('height', H - m.b - m.t).style('fill', 'transparent')
    .on('pointermove', (ev, r) => { tip.hidden = false; tip.replaceChildren(); const add = (t, strong) => { const p = document.createElement('div'); if (strong) p.style.fontWeight = '600'; p.textContent = t; tip.append(p); }; add(r.month, true); add('Income ' + O_I(r.income)); add('Costs ' + O_I(r.costs)); add('Net ' + O_I(r.net)); const pt = d3.pointer(ev, el); const tw = tip.offsetWidth; tip.style.left = Math.min(Math.max(0, pt[0] + 12), el.clientWidth - tw) + 'px'; tip.style.top = Math.max(0, pt[1] - 10) + 'px'; })
    .on('pointerleave', () => { tip.hidden = true; });
});
