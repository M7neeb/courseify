// Where the relay runs: Vercel, in Frankfurt. WebUntis does not answer Cloudflare at all. Nothing is stored.

import { handle, type Env } from './worker.ts';
import { untisFetch } from './untisLine.ts';

const go = ((url: string, init?: RequestInit) => (new URL(url).hostname.endsWith('.webuntis.com') ? untisFetch(url, init) : fetch(url, init))) as typeof fetch;

/** So many calls a minute from one address, counted by each running copy. Cloudflare has this built in. */
const PER_MINUTE = 20;
const seen = new Map<string, { from: number; calls: number }>();

const LIMIT: NonNullable<Env['LIMIT']> = {
  async limit({ key }) {
    const now = Date.now();
    if (seen.size > 5_000) seen.clear();
    const last = seen.get(key);
    const entry = last && now - last.from < 60_000 ? last : { from: now, calls: 0 };
    entry.calls += 1;
    seen.set(key, entry);
    return { success: entry.calls <= PER_MINUTE };
  }
};

export default {
  fetch(request: Request): Promise<Response> {
    const headers = new Headers(request.headers);
    // Vercel sets this one itself, whatever the caller sent.
    headers.set('CF-Connecting-IP', request.headers.get('x-real-ip') ?? '');
    return handle(new Request(request, { headers }), { LIMIT }, go);
  }
};
