// All settings come from the environment (backend/.env in development).
const env = process.env;

export const config = {
  port: Number(env.PORT) || 3001,
  cacheTtlMs: (Number(env.CACHE_TTL) || 300) * 1000,
  zoho: {
    clientId: env.ZOHO_CLIENT_ID || '',
    clientSecret: env.ZOHO_CLIENT_SECRET || '',
    refreshToken: env.ZOHO_REFRESH_TOKEN || '',
    orgId: env.ZOHO_ORG_ID || '60076310109',
    accountsUrl: env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.in',
    apiUrl: env.ZOHO_API_URL || 'https://www.zohoapis.in/books/v3',
    maxPages: 10,
    perPage: 200,
  },
};

export const zohoConfigured = () =>
  Boolean(config.zoho.clientId && config.zoho.clientSecret && config.zoho.refreshToken);
