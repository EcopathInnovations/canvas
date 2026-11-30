import { useEffect, useState } from 'react';

// Fetches /api/data/:id. Returns { status: 'loading'|'ok'|'error', data, error, reload }.
export function useData(id, params = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '')).toString();
  const [tick, setTick] = useState(0);
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, status: 'loading' }));
    const fresh = tick ? (qs ? '&' : '') + 'fresh=1' : '';
    fetch(`/api/data/${id}${qs || fresh ? '?' : ''}${qs}${fresh}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
        return body;
      })
      .then((data) => live && setState({ status: 'ok', data }))
      .catch((error) => live && setState({ status: 'error', error: error.message }));
    return () => { live = false; };
  }, [id, qs, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

export const rowsOf = (d) => (d.status === 'ok' && Array.isArray(d.data?.rows) ? d.data.rows : []);
