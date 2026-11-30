// Thin Zoho Books REST client. Read-only: only GET is exposed on purpose (see CLAUDE.md).
import { config } from '../config.js';
import { getAccessToken } from './auth.js';

const unwrap = (json) => {
  if (!json || json.status === 'failure' || (json.code && json.code !== 0)) {
    throw new Error((json && json.message) || 'Zoho Books returned an error');
  }
  return json;
};

export async function zohoGet(path, query = {}) {
  const url = new URL(config.zoho.apiUrl + path);
  const params = { organization_id: config.zoho.orgId, ...query };
  for (const [k, v] of Object.entries(params)) {
    if (v == null) continue;
    url.searchParams.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  }
  const token = await getAccessToken();
  const res = await fetch(url, { headers: { Authorization: `Zoho-oauthtoken ${token}` } });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error((json && json.message) || `Zoho Books HTTP ${res.status}`);
  return unwrap(json);
}

// Follows page_context.has_more_page up to maxPages. Returns every item under `key`.
export async function zohoList(path, key, query = {}) {
  const { maxPages, perPage } = config.zoho;
  let page = 1;
  let body = await zohoGet(path, { per_page: perPage, ...query, page });
  let items = [...(body[key] || [])];
  while (body.page_context?.has_more_page && page < maxPages) {
    page += 1;
    body = await zohoGet(path, { per_page: perPage, ...query, page });
    items = items.concat(body[key] || []);
  }
  return { items, truncated: Boolean(body.page_context?.has_more_page) };
}

// Pages through a list sorted newest first and stops once `done(items)` says the last page
// went far enough back (or after hardMax pages, flagging truncated). Used where Zoho ignores
// date filters, such as /banktransactions.
export async function zohoListUntil(path, key, query, done, hardMax = 30) {
  const { perPage } = config.zoho;
  let page = 0;
  let items = [];
  let body;
  do {
    page += 1;
    body = await zohoGet(path, { per_page: perPage, ...query, page });
    const got = body[key] || [];
    items = items.concat(got);
    if (!got.length || done(got)) return { items, truncated: false };
  } while (body.page_context?.has_more_page && page < hardMax);
  return { items, truncated: Boolean(body.page_context?.has_more_page) };
}
