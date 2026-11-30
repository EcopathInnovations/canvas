// Exchanges the long-lived refresh token for a short-lived access token and caches it.
import { config } from '../config.js';

let cached = { token: null, expiresAt: 0 };
let inflight = null;

export async function getAccessToken() {
  if (cached.token && Date.now() < cached.expiresAt - 60_000) return cached.token;
  if (inflight) return inflight;
  inflight = (async () => {
    const { accountsUrl, clientId, clientSecret, refreshToken } = config.zoho;
    const body = new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
    });
    const res = await fetch(`${accountsUrl}/oauth/v2/token`, { method: 'POST', body });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.access_token) {
      throw new Error(`Zoho sign-in failed: ${json.error || res.status}`);
    }
    cached = { token: json.access_token, expiresAt: Date.now() + (json.expires_in || 3600) * 1000 };
    return cached.token;
  })();
  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}
