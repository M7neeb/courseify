// WebUntis drops many new connections from a data centre before it answers anything. So a call that was cut off
// without an answer is made again a few times, and a connection that stands is kept for the next call. Every call the relay makes only reads or signs in: twice does no harm.

import { Agent, request as httpsRequest } from 'node:https';
import { Readable } from 'node:stream';

const TRIES = 10;
/** The first pause; each one is twice as long, up to a second. The drops come in bursts. */
const PAUSE = 100;

type Line = { send: typeof httpsRequest; agent: Agent };
// The curves keep the greeting short: the longer one Node sends by itself is dropped more often.
const LINE: Line = { send: httpsRequest, agent: new Agent({ keepAlive: true, maxSockets: 6, ecdhCurve: 'X25519:P-256:P-384' }) };

function once(url: string, init: RequestInit, { send, agent }: Line): Promise<Response> {
  return new Promise((resolve, reject) => {
    const body = init.body == null ? undefined : String(init.body);
    const headers = Object.fromEntries(new Headers(init.headers));
    if (body !== undefined) headers['content-length'] = String(Buffer.byteLength(body));
    const options = { method: init.method ?? 'GET', headers, signal: init.signal ?? undefined, agent };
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
export async function untisFetch(url: string, init: RequestInit = {}, line = LINE, pause = PAUSE): Promise<Response> {
  for (let left = TRIES; ; left -= 1) {
    try {
      return await once(url, init, line);
    } catch (error) {
      if (left <= 1 || (error as { code?: string }).code !== 'ECONNRESET') throw error;
      await new Promise((r) => setTimeout(r, Math.min(1000, pause * 2 ** (TRIES - left))));
    }
  }
}
