import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('API answers health and refuses data without Zoho config', async () => {
  for (const k of ['ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN']) delete process.env[k];
  const server = createApp().listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;
  try {
    assert.equal((await fetch(base + '/health')).status, 200);
    const sources = await (await fetch(base + '/sources')).json();
    assert.equal(sources.filter((s) => s.kind === 'dataset').length, 20);
    assert.equal((await fetch(base + '/data/kpi_pl')).status, 503);
  } finally {
    server.close();
  }
});
