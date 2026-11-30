// In-memory cache of dataset results. Replace with the Postgres sync later.
import { config } from './config.js';
import { datasets } from './zoho/datasets.js';

const store = new Map(); // key -> { value, at } or { promise }

export async function getDataset(id, params = {}, { fresh = false } = {}) {
  const def = datasets[id];
  if (!def) throw Object.assign(new Error(`Unknown dataset ${id}`), { status: 404 });
  const scoped = Object.fromEntries((def.params || []).map((k) => [k, params[k]]));
  const key = id + JSON.stringify(scoped);
  const hit = store.get(key);
  if (!fresh && hit?.value && Date.now() - hit.at < config.cacheTtlMs) return hit.value;
  if (hit?.promise) return hit.promise;
  const promise = def
    .fetch(scoped)
    .then(({ rows, truncated }) => {
      const value = { id, title: def.title, description: def.description, rows, truncated, asOf: new Date().toISOString() };
      store.set(key, { value, at: Date.now() });
      return value;
    })
    .catch((err) => {
      store.delete(key);
      throw err;
    });
  store.set(key, { ...hit, promise });
  return promise;
}

export const clearCache = () => store.clear();
