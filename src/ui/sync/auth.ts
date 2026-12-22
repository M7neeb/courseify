// Google sign-in for sync, by redirect: a Home Screen app on the iPhone cannot use sign-in pop-ups.
// The app goes to Google and comes back with a one-time code. A small helper (server/token-helper.js)
// trades the code for a one-hour access token plus a refresh token, so the learner signs in once per
// device and the app renews the access token by itself for months. No password ever reaches the app,
// and the tokens only open the app's own hidden Drive folder.

import { becomeShared, expectShared, isShared, tabStore, takeExpected } from '../../core/shared.ts';
import { DRIVE_SCOPE, GOOGLE_CLIENT_ID, TOKEN_HELPER_URL } from './config.ts';

const TOKEN_KEY = 'course-app:syncToken';
const REFRESH_KEY = 'course-app:syncRefresh';
const PENDING_KEY = 'course-app:syncPending';
const ACCOUNT_KEY = 'course-app:syncAccount';

/** What this device remembers about sync between visits. */
export interface SyncAccount {
  connected: boolean;
  email?: string;
  lastSyncAt?: string;
  /** Google no longer accepts this device's sign-in: the learner has to connect again. */
  needsSignIn?: boolean;
}

interface Pending {
  nonce: string;
  verifier: string;
  returnHash: string;
}

/** Google no longer accepts the saved sign-in (revoked, or it ran out). */
export class SignInNeededError extends Error {}
/** The helper or Google could not be reached. */
export class TokenHelperError extends Error {}

/** How the last trip to Google ended, read once by the sync module on start. */
export type RedirectOutcome = 'connected' | 'refused' | 'failed';
let outcome: Promise<RedirectOutcome> | null = null;

export async function takeRedirectOutcome(): Promise<RedirectOutcome | null> {
  const value = outcome;
  outcome = null;
  return value;
}

/**
 * Reads Google's answer out of the address (if there is one), puts the learner back where they were
 * and starts trading the code for tokens. Runs before the router looks at the address.
 */
export function takeRedirect(): void {
  if (typeof location === 'undefined' || !/[?&](code|error)=/.test(location.search)) return;
  const params = new URLSearchParams(location.search);
  if (!params.has('state')) return;
  const shared = takeExpected();
  const notes = shared ? tabStore() : localStorage;
  const pending = readJson<Pending>(notes, PENDING_KEY);
  remove(notes, PENDING_KEY);
  const back = pending?.returnHash && pending.returnHash.startsWith('#/') ? pending.returnHash : '#/settings/section/data';
  history.replaceState(null, '', location.pathname + back);
  // Only an answer to a request this app made counts.
  if (!pending || params.get('state') !== pending.nonce) return;
  const code = params.get('code');
  if (!code) {
    outcome = Promise.resolve('refused');
    return;
  }
  if (shared) becomeShared();
  outcome = callHelper('/token', { code, code_verifier: pending.verifier, redirect_uri: redirectUri() }).then(
    () => {
      saveAccount({ ...loadAccount(), connected: true, needsSignIn: false });
      return 'connected' as const;
    },
    () => 'failed' as const
  );
}

/** Goes to Google, which shows its account and permission screens. */
export async function signIn(shared = isShared()): Promise<void> {
  const nonce = randomId();
  const verifier = randomId() + randomId();
  const returnHash = location.hash.startsWith('#/') ? location.hash : '#/home';
  expectShared(shared);
  writeJson<Pending>(shared ? tabStore() : localStorage, PENDING_KEY, { nonce, verifier, returnHash });
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: DRIVE_SCOPE,
    access_type: 'offline',
    // Google only hands out a refresh token when it shows the permission screen.
    prompt: 'consent select_account',
    state: nonce,
    code_challenge: await sha256Base64Url(verifier),
    code_challenge_method: 'S256'
  });
  const email = loadAccount().email;
  if (email) params.set('login_hint', email);
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

/**
 * A valid access token, renewed through the helper when the old one has run out. Null when this
 * device has no saved sign-in at all.
 */
export async function getAccessToken(): Promise<string | null> {
  const saved = readJson<{ token: string; expiresAt: number }>(localStorage, TOKEN_KEY);
  if (saved && typeof saved.token === 'string' && saved.expiresAt > Date.now()) return saved.token;
  const refresh = readString(REFRESH_KEY);
  if (!refresh) return null;
  return callHelper('/refresh', { refresh_token: refresh });
}

/** Forgets the access token (Google said it is no longer valid); the refresh token gets a new one. */
export function dropToken(): void {
  remove(localStorage, TOKEN_KEY);
}

/** Disconnects this device. The data in Drive stays, so connecting again picks it up. */
export async function signOut(): Promise<void> {
  const refresh = readString(REFRESH_KEY);
  remove(localStorage, TOKEN_KEY);
  remove(localStorage, REFRESH_KEY);
  saveAccount({ connected: false });
  if (!refresh) return;
  try {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refresh)}`, { method: 'POST' });
  } catch {
    /* offline: the app has forgotten the token, which is what matters on this device */
  }
}

function redirectUri(): string {
  return location.origin + location.pathname;
}

/** Calls the helper, saves what it returns and gives back the access token. */
async function callHelper(path: '/token' | '/refresh', body: Record<string, string>): Promise<string> {
  let res: Response;
  try {
    res = await fetch(TOKEN_HELPER_URL + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch {
    throw new TokenHelperError('unreachable');
  }
  if (res.status === 401) {
    remove(localStorage, TOKEN_KEY);
    remove(localStorage, REFRESH_KEY);
    saveAccount({ ...loadAccount(), needsSignIn: true });
    throw new SignInNeededError('signin');
  }
  const data = (await res.json().catch(() => null)) as { access_token?: unknown; expires_in?: unknown; refresh_token?: unknown } | null;
  if (!res.ok || !data || typeof data.access_token !== 'string') throw new TokenHelperError(String(res.status));
  const seconds = Number(data.expires_in ?? 3600);
  writeJson(localStorage, TOKEN_KEY, { token: data.access_token, expiresAt: Date.now() + Math.max(60, seconds - 60) * 1000 });
  if (typeof data.refresh_token === 'string') writeString(REFRESH_KEY, data.refresh_token);
  return data.access_token;
}

async function sha256Base64Url(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...digest)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function loadAccount(): SyncAccount {
  const saved = readJson<SyncAccount>(localStorage, ACCOUNT_KEY);
  return saved && typeof saved === 'object' ? { ...saved, connected: saved.connected === true } : { connected: false };
}

export function saveAccount(account: SyncAccount): void {
  writeJson(localStorage, ACCOUNT_KEY, account);
}

function randomId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function readString(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeString(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: sync works for this visit only */
  }
}

function readJson<T>(store: Storage, key: string): T | null {
  try {
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson<T>(store: Storage, key: string, value: T): void {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked: sync works for this visit only */
  }
}

function remove(store: Storage, key: string): void {
  try {
    store.removeItem(key);
  } catch {
    /* nothing to remove */
  }
}
