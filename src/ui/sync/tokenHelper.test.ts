import { test } from 'node:test';
import assert from 'node:assert/strict';
import helper from '../../../server/token-helper.js';

const env = { GOOGLE_CLIENT_ID: 'id.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'secret' };
const APP = 'https://m7neeb.github.io';

function post(path: string, body: unknown, origin = APP): Request {
  return new Request(`https://helper.example${path}`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

/** Replaces fetch (the call to Google) for one test and records what was sent. */
function fakeGoogle(status: number, reply: unknown): { sent: URLSearchParams[]; restore: () => void } {
  const original = globalThis.fetch;
  const sent: URLSearchParams[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent.push(init.body as URLSearchParams);
    return new Response(JSON.stringify(reply), { status });
  }) as typeof fetch;
  return { sent, restore: () => (globalThis.fetch = original) };
}

test('trades a code for tokens with the secret, PKCE verifier and redirect', async () => {
  const google = fakeGoogle(200, { access_token: 'a', expires_in: 3599, refresh_token: 'r' });
  try {
    const res = await helper.fetch(post('/token', { code: 'c', code_verifier: 'v', redirect_uri: `${APP}/courseify/` }), env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), APP);
    assert.deepEqual(await res.json(), { access_token: 'a', expires_in: 3599, refresh_token: 'r' });
    const form = google.sent[0];
    assert.equal(form.get('grant_type'), 'authorization_code');
    assert.equal(form.get('client_secret'), 'secret');
    assert.equal(form.get('code_verifier'), 'v');
    assert.equal(form.get('redirect_uri'), `${APP}/courseify/`);
  } finally {
    google.restore();
  }
});

test('renews an access token from a refresh token', async () => {
  const google = fakeGoogle(200, { access_token: 'b', expires_in: 3599 });
  try {
    const res = await helper.fetch(post('/refresh', { refresh_token: 'r' }), env);
    assert.deepEqual(await res.json(), { access_token: 'b', expires_in: 3599 });
    assert.equal(google.sent[0].get('grant_type'), 'refresh_token');
  } finally {
    google.restore();
  }
});

test('a refresh token Google no longer accepts comes back as 401', async () => {
  const google = fakeGoogle(400, { error: 'invalid_grant' });
  try {
    const res = await helper.fetch(post('/refresh', { refresh_token: 'old' }), env);
    assert.equal(res.status, 401);
  } finally {
    google.restore();
  }
});

test('refuses other websites and other redirect addresses, and never calls Google for them', async () => {
  const google = fakeGoogle(200, { access_token: 'x' });
  try {
    const other = await helper.fetch(post('/refresh', { refresh_token: 'r' }, 'https://evil.example'), env);
    assert.equal(other.status, 403);
    assert.equal(other.headers.get('Access-Control-Allow-Origin'), null);
    const badRedirect = await helper.fetch(post('/token', { code: 'c', code_verifier: 'v', redirect_uri: 'https://evil.example/' }), env);
    assert.equal(badRedirect.status, 400);
    // A look-alike host that starts with the app's address.
    const lookAlike = await helper.fetch(post('/token', { code: 'c', code_verifier: 'v', redirect_uri: 'https://m7neeb.github.io.evil.example/' }), env);
    assert.equal(lookAlike.status, 400);
    assert.equal(google.sent.length, 0);
  } finally {
    google.restore();
  }
});

test('says so when the secret has not been added yet', async () => {
  const res = await helper.fetch(post('/refresh', { refresh_token: 'r' }), { GOOGLE_CLIENT_ID: 'id' });
  assert.equal(res.status, 503);
  const health = await helper.fetch(new Request('https://helper.example/health'), { GOOGLE_CLIENT_ID: 'id' });
  assert.deepEqual(await health.json(), { ok: false });
});
