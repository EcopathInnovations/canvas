import { Router } from 'express';
import { datasets } from '../zoho/datasets.js';
import { calcs } from '../calcs/index.js';
import { getDataset } from '../cache.js';
import { zohoConfigured } from '../config.js';

export const api = Router();

api.get('/health', (_req, res) => res.json({ ok: true, zoho: zohoConfigured() }));

// Every source the app can show, so the UI can say where each number comes from.
api.get('/sources', (_req, res) => {
  const meta = (kind) => ([id, d]) => ({ id, kind, title: d.title, description: d.description, inputs: d.inputs || [], params: d.params || [] });
  res.json([...Object.entries(datasets).map(meta('dataset')), ...Object.entries(calcs).map(meta('calc'))]);
});

// GET /api/data/:id  → a Zoho dataset or a calc built from datasets.
// Query string carries page params (client, vendor, po_id, so_id, inv_id). ?fresh=1 skips the cache.
api.get('/data/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const params = { ...req.query };
    const fresh = params.fresh === '1';
    if (datasets[id]) return res.json(await getDataset(id, params, { fresh }));
    const calc = calcs[id];
    if (!calc) return res.status(404).json({ error: `Unknown data source ${id}` });
    const inputs = await Promise.all(calc.inputs.map((d) => getDataset(d, params, { fresh })));
    const scoped = Object.fromEntries((calc.params || []).map((k) => [k, params[k]]));
    const rows = calc.fn(...inputs.map((d) => d.rows), scoped);
    res.json({
      id,
      title: calc.title,
      description: calc.description,
      rows,
      truncated: inputs.some((d) => d.truncated),
      asOf: inputs.map((d) => d.asOf).sort()[0], // oldest input
      sources: inputs.map(({ id: sid, title, asOf, truncated }) => ({ id: sid, title, asOf, truncated })),
    });
  } catch (err) {
    next(err);
  }
});
