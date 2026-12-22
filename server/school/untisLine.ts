// WebUntis drops many new connections from a data centre before it answers anything. So a call that was cut off
// without an answer is made again a few times. Every call the relay makes only reads or signs in: twice does no harm.

import { request as httpsRequest } from 'node:https';
import { Readable } from 'node:stream';

const TRIES = 8;
const PAUSE = 150;

function once(url: string, init: RequestInit, send: typeof httpsRequest): Promise<Response> {
  return new Promise((resolve, reject) => {
    const body = init.body == null ? undefined : String(init.body);
    const headers = Object.fromEntries(new Headers(init.headers));
    if (body !== undefined) headers['content-length'] = String(Buffer.byteLength(body));
    // The curves keep the greeting short: the longer one Node sends by itself is dropped more often.
    const options = { method: init.method ?? 'GET', headers, signal: init.signal ?? undefined, agent: false as const, ecdhCurve: 'X25519:P-256:P-384' };
    const req = send(url, options, (res) => {
      const back = new Headers();
      for (let i = 0; i < res.rawHeaders.length; i += 2) back.append(res.rawHeaders[i], res.rawHeaders[i + 1]);
      const status = res.statusCode ?? 502;
      const empty = status === 204 || status === 304;
      if (empty) res.resume();
      resolve(new Response(empty ? null : (Readable.toWeb(res) as ReadableStream), { status, headers: back }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

/** fetch for WebUntis, with as much of it as the relay uses. */
export async function untisFetch(url: string, init: RequestInit = {}, send: typeof httpsRequest = httpsRequest, pause = PAUSE): Promise<Response> {
  for (let left = TRIES; ; left -= 1) {
    try {
      return await once(url, init, send);
    } catch (error) {
      if (left <= 1 || (error as { code?: string }).code !== 'ECONNRESET') throw error;
      await new Promise((r) => setTimeout(r, pause));
    }
  }
}
