// Cloudflare Worker that keeps Google Drive sign-in alive for months instead of an hour.
// Google only hands out long-lived refresh tokens in exchange for the app's client secret, which
// cannot live in a static site. This worker holds the secret and does the two exchanges; it stores
// nothing. The refresh token itself stays on the learner's device.
//
// Needs one secret, GOOGLE_CLIENT_SECRET (Cloudflare dashboard: the worker's Settings, Variables and
// Secrets). GOOGLE_CLIENT_ID can be set there too to override the built-in one.

const ALLOWED_ORIGINS = ['https://m7neeb.github.io', 'http://localhost:5173', 'http://localhost:4173'];
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CLIENT_ID = '237779205869-nc00077c34je7gsljlo4a9sgushr4qnl.apps.googleusercontent.com';

export default {
  async fetch(request, env) {
    const clientId = env.GOOGLE_CLIENT_ID || CLIENT_ID;
    const origin = request.headers.get('Origin') ?? '';
    const cors = ALLOWED_ORIGINS.includes(origin)
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' }
      : {};
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    const path = new URL(request.url).pathname;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method === 'GET' && path === '/health') {
      return reply(200, { ok: Boolean(env.GOOGLE_CLIENT_SECRET) });
    }
    if (request.method !== 'POST' || !cors['Access-Control-Allow-Origin']) return reply(403, { error: 'forbidden' });
    if (!env.GOOGLE_CLIENT_SECRET) return reply(503, { error: 'not_configured' });

    let input;
    try {
      input = await request.json();
    } catch {
      return reply(400, { error: 'bad_request' });
    }

    const form = new URLSearchParams({ client_id: clientId, client_secret: env.GOOGLE_CLIENT_SECRET });
    if (path === '/token' && typeof input.code === 'string' && typeof input.code_verifier === 'string' && typeof input.redirect_uri === 'string') {
      // The redirect must be one of the app's own addresses, or anyone could use this worker.
      if (!ALLOWED_ORIGINS.some((o) => input.redirect_uri.startsWith(o + '/'))) return reply(400, { error: 'bad_request' });
      form.set('grant_type', 'authorization_code');
      form.set('code', input.code);
      form.set('code_verifier', input.code_verifier);
      form.set('redirect_uri', input.redirect_uri);
    } else if (path === '/refresh' && typeof input.refresh_token === 'string') {
      form.set('grant_type', 'refresh_token');
      form.set('refresh_token', input.refresh_token);
    } else {
      return reply(400, { error: 'bad_request' });
    }

    let google;
    try {
      google = await fetch(GOOGLE_TOKEN_URL, { method: 'POST', body: form });
    } catch {
      return reply(502, { error: 'google_unreachable' });
    }
    const data = await google.json().catch(() => ({}));
    if (!google.ok) {
      // invalid_grant: the learner revoked access or the token ran out; the app asks them to sign in again.
      return reply(data.error === 'invalid_grant' ? 401 : 502, { error: data.error ?? 'google_error' });
    }
    return reply(200, {
      access_token: data.access_token,
      expires_in: data.expires_in,
      ...(data.refresh_token ? { refresh_token: data.refresh_token } : {})
    });
  }
};
