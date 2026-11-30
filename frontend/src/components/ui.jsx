import { asOf } from '../lib/format.js';
import { rowsOf } from '../lib/api.js';

// Shows where a number came from and how fresh it is (a v1 rule: every number is traceable).
export function Source({ d }) {
  if (d.status !== 'ok') return null;
  const { title, asOf: at, truncated } = d.data;
  return (
    <p className="source">
      Source: {title} · Zoho Books · as of {asOf(at)}
      {truncated && <span className="bad"> · Zoho has more rows than were loaded</span>}
    </p>
  );
}

export function Kpi({ label, d, field, fmt, tone, sub }) {
  const r = d.status === 'ok' ? d.data.rows[0] : null;
  const v = r ? r[field] : null;
  const t = r && tone ? tone(v) : '';
  return (
    <div className="kpi" title={d.status === 'ok' ? `${d.data.title}: ${d.data.description}` : ''}>
      <span>{label}</span>
      <b className={t}>{d.status === 'loading' ? '…' : r ? fmt(v, r) : '—'}</b>
      {sub && r && <small>{sub(r)}</small>}
    </div>
  );
}

// cols: [{ label, v: (row) => text, n: numeric?, cls: (row) => className }]
export function Table({ d, cols, prep = (r) => r, rowKey, onRow, selected, empty = 'Nothing here.', max = 400 }) {
  let body;
  if (d.status === 'loading') body = <Msg cols={cols}>Loading from Zoho Books…</Msg>;
  else if (d.status === 'error') body = <Msg cols={cols}>Could not load: {d.error}</Msg>;
  else {
    const all = prep(rowsOf(d).slice());
    const rows = all.slice(0, max);
    body = rows.length ? (
      <>
        {rows.map((r, i) => (
          <tr
            key={rowKey ? rowKey(r) : i}
            className={[onRow && 'click', r.depth === 0 && 'sec', selected && selected(r) && 'on'].filter(Boolean).join(' ')}
            onClick={onRow ? () => onRow(r) : undefined}
          >
            {cols.map((c, j) => (
              <td key={j} className={[c.n && 'r', c.cls && c.cls(r)].filter(Boolean).join(' ')} style={c.pad ? { paddingLeft: c.pad(r) } : undefined}>
                {c.v(r)}
              </td>
            ))}
          </tr>
        ))}
        {all.length > max && <Msg cols={cols}>Showing the first {max} of {all.length} rows.</Msg>}
      </>
    ) : (
      <Msg cols={cols}>{empty}</Msg>
    );
  }
  return (
    <div className="tw">
      <table>
        <thead>
          <tr>{cols.map((c, j) => <th key={j} className={c.n ? 'r' : ''}>{c.label}</th>)}</tr>
        </thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  );
}

const Msg = ({ cols, children }) => (
  <tr>
    <td colSpan={cols.length} className="msg">{children}</td>
  </tr>
);

export const Callout = ({ children }) => <p className="callout">{children}</p>;
