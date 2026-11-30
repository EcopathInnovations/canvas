import { useState } from 'react';
import { inr } from '../lib/format.js';

// Grouped bars: income vs costs per month. Plain SVG, scales to its container width.
export default function MonthlyChart({ rows, status }) {
  const [tip, setTip] = useState(null);
  if (status === 'loading') return <div className="chart muted">Loading…</div>;
  if (status === 'error') return <div className="chart muted">Monthly figures could not be loaded.</div>;
  if (!rows.length) return <div className="chart muted">—</div>;
  const W = 720, H = 260, m = { t: 10, r: 8, b: 26, l: 64 };
  const max = Math.max(1, ...rows.map((r) => Math.max(r.income, r.costs)));
  const y = (v) => H - m.b - (Math.max(0, v) / max) * (H - m.t - m.b);
  const band = (W - m.l - m.r) / rows.length;
  const bw = band * 0.36;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monthly income and costs as booked in Zoho Books">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={m.l - 6} y={y(t) + 4} textAnchor="end">{inr(t)}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const x = m.l + i * band + band * 0.14;
          return (
            <g key={r.month} onPointerEnter={() => setTip(r)} onPointerLeave={() => setTip(null)}>
              <rect x={m.l + i * band} y={m.t} width={band} height={H - m.t - m.b} fill="transparent" />
              <rect x={x} y={y(r.income)} width={bw} height={H - m.b - y(r.income)} className="s0" />
              <rect x={x + bw} y={y(r.costs)} width={bw} height={H - m.b - y(r.costs)} className="s1" />
              <text x={m.l + i * band + band / 2} y={H - 8} textAnchor="middle">{String(r.month).replace(' 20', ' ’')}</text>
            </g>
          );
        })}
      </svg>
      <p className="legend"><i className="s0" /> Income <i className="s1" /> Costs
        {tip && <span> · {tip.month}: income {inr(tip.income)}, costs {inr(tip.costs)}, net {inr(tip.net)}</span>}
      </p>
    </div>
  );
}
