import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { api } from './routes/api.js';
import { zohoConfigured } from './config.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use('/api', (req, res, next) => {
    if (req.path !== '/health' && req.path !== '/sources' && !zohoConfigured()) {
      return res.status(503).json({ error: 'Zoho Books is not configured. Copy .env.example to backend/.env and fill it in.' });
    }
    next();
  });
  app.use('/api', api);

  // In production the backend also serves the built frontend.
  const dist = fileURLToPath(new URL('../../frontend/dist', import.meta.url));
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile('index.html', { root: dist }));
  }

  app.use((err, _req, res, _next) => {
    const status = err.status || 502;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: err.message || 'Something went wrong' });
  });
  return app;
}
