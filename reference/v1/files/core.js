window.ecf = {
  inr: (v) => { if (v == null || isNaN(v)) return '—'; const s = v < 0 ? '−' : ''; const a = Math.abs(v); if (a >= 1e7) return s + '₹' + (a / 1e7).toFixed(2) + ' Cr'; if (a >= 1e5) return s + '₹' + (a / 1e5).toFixed(1) + ' L'; return s + '₹' + Math.round(a).toLocaleString('en-IN'); },
  full: (v) => { if (v == null || isNaN(v)) return '—'; return (v < 0 ? '−' : '') + '₹' + Math.round(Math.abs(v)).toLocaleString('en-IN'); },
  pct: (v) => (v == null || isNaN(v)) ? '—' : Math.round(v * 100) + '%',
  num: (v) => (v == null || isNaN(v)) ? '' : Number(v).toLocaleString('en-IN', {maximumFractionDigits: 2}),
  date: (s) => { if (!s) return ''; const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z'); return isNaN(d) ? String(s) : d3.utcFormat('%d %b %Y')(d); },
  past: (s) => { if (!s) return null; const d = Date.parse(String(s).slice(0, 10) + 'T00:00:00Z'); if (isNaN(d)) return null; const t = new Date(); return Math.round((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - d) / 864e5); },
  st: (s) => String(s || '').replace(/_/g, ' ')
};
window.ecMatch = (name, text) => { const a = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); const b = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if (!a || b.length < 3) return false; return a.includes(b) || b.includes(a); };
window.ecKey = (k) => String(k).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D');
window.ecKpi = (id, field, fmt, tone) => (el) => {
  const k = dash.data(id);
  if (k.status === 'loading') { el.textContent = '—'; return; }
  el.classList.remove('dash-skeleton');
  const r = k.status === 'ok' && Array.isArray(k.data) && k.data[0];
  if (!r) { el.textContent = '—'; return; }
  el.textContent = fmt(r[field], r);
  if (tone) { const t = tone(r[field], r); el.classList.toggle('ec-bad', t === 'bad'); el.classList.toggle('ec-ok', t === 'ok'); }
};
window.ecTable = (el, id, prep, cols, o) => {
  o = o || {};
  const d = dash.data(id);
  el.replaceChildren();
  const msg = (t) => { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = cols.length; td.className = 'ec-msg'; td.textContent = t; tr.append(td); el.append(tr); };
  if (d.status === 'loading') { msg('Loading from Zoho Books…'); return; }
  if (d.status === 'error') { msg('This could not be loaded from Zoho Books.'); return; }
  if (d.status !== 'ok') return;
  let rows = prep(Array.isArray(d.data) ? d.data.slice() : []);
  if (!rows.length) { msg(o.empty || 'Nothing here.'); return; }
  const max = o.max || 400; const all = rows.length; if (all > max) rows = rows.slice(0, max);
  for (const r of rows) {
    const tr = document.createElement('tr');
    if (o.key) tr.dataset.key = ecKey(o.key(r));
    if (r.depth === 0) tr.classList.add('sec');
    if (o.click) { tr.classList.add('click'); tr.addEventListener('click', () => o.click(r)); }
    if (o.on && o.on(r)) tr.classList.add('on');
    for (const c of cols) { const td = document.createElement('td'); td.textContent = c.v(r); if (c.n) td.className = 'r'; if (c.cls) { const k = c.cls(r); if (k) td.classList.add(k); } if (c.pad) td.style.paddingLeft = c.pad(r); tr.append(td); }
    el.append(tr);
  }
  if (all > max) msg('Showing the first ' + max + ' of ' + all + ' rows. Download them all from Sources.');
  if (d.truncated) msg('Zoho Books has more rows than were loaded.');
};
window.ecGo = (id) => setTimeout(() => { const e = document.getElementById(id); if (e) e.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 80);
window.ecOpen = (doc, docId) => { const p = {doc: doc}; p[doc + '_id'] = String(docId); dash.setParams(p); ecGo('doc-detail'); };
window.ecPager = (key, map, cols) => async ({answer, call, args}) => {
  const un = (a) => { a = a || {}; const b = a.data || a; if (a.status === 'failure' || (b.code && b.code !== 0)) throw new Error(b.message || 'Zoho Books returned an error'); return b; };
  let b = un(answer); let list = (b[key] || []).slice(); let page = 1;
  while (b.page_context && b.page_context.has_more_page && page < 10) { page += 1; const next = JSON.parse(JSON.stringify(args)); next.body.arguments.query_params.page = page; b = un(await call('ZohoMCP_executeTool', next)); list = list.concat(b[key] || []); }
  return {columns: cols, rows: list.map(map), truncated: !!(b.page_context && b.page_context.has_more_page)};
};
window.ecDetail = (key, head, line) => ({answer}) => {
  const a = answer || {}; const b = a.data || a;
  if (a.status === 'failure' || (b.code && b.code !== 0)) throw new Error(b.message || 'Zoho Books returned an error');
  const d = b[key]; if (!d) throw new Error(b.message || 'Zoho Books returned no document');
  const h = head(d);
  const rows = (d.line_items || []).map((li, i) => Object.assign({line: i + 1}, h, line(li)));
  if (!rows.length) rows.push(Object.assign({line: 0}, h));
  return {columns: Object.keys(rows[0]), rows: rows};
};
