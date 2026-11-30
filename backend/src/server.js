import { createApp } from './app.js';
import { config, zohoConfigured } from './config.js';

createApp().listen(config.port, () => {
  console.log(`ECOPATH API on http://localhost:${config.port}`);
  if (!zohoConfigured()) console.warn('Zoho Books is not configured: see .env.example');
});
