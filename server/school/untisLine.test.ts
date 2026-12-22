import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { Agent, createServer, request, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { untisFetch } from './untisLine.ts';

const line = () => ({ send: request, agent: new Agent({ keepAlive: true }) }) as unknown as Parameters<typeof untisFetch>[2];

/** A server that cuts off the first calls without a word. */
async function flaky(t: TestContext, drops: number, answer: RequestListener) {
  let calls = 0;
  const server = createServer((req, res) => (++calls <= drops ? req.socket.resetAndDestroy() : answer(req, res)));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`, calls: () => calls };
}

test('a call that is cut off is made again, whole', async (t) => {
  const s = await flaky(t, 3, (req, res) => {
    let body = '';
    req.on('data', (c) => (body += c)).on('end', () => res.writeHead(201, [['Set-Cookie', 'a=1'], ['Set-Cookie', 'b=2']] as never).end(`${req.method} ${req.headers['x-a']} ${body}`));
  });
  const res = await untisFetch(s.url, { method: 'POST', headers: { 'X-A': 'yes' }, body: 'Köln' }, line(), 0);
  assert.equal(res.status, 201);
  assert.equal(await res.text(), 'POST yes Köln');
  assert.deepEqual(res.headers.getSetCookie(), ['a=1', 'b=2']);
  assert.equal(s.calls(), 4);
});

test('it gives up after a few tries', async (t) => {
  const s = await flaky(t, 99, () => {});
  await assert.rejects(untisFetch(s.url, {}, line(), 0), { code: 'ECONNRESET' });
  assert.equal(s.calls(), 10);
});

test('an answer is an answer, also a bad one', async (t) => {
  const s = await flaky(t, 0, (_, res) => res.writeHead(500).end('no'));
  assert.equal((await untisFetch(s.url, {}, line(), 0)).status, 500);
  assert.equal(s.calls(), 1);
});

test('it does not wait longer than it may', async (t) => {
  const s = await flaky(t, 0, () => {});
  await assert.rejects(untisFetch(s.url, { signal: AbortSignal.timeout(50) }, line(), 0));
  assert.equal(s.calls(), 1);
});

test('a connection that stands is used again', async (t) => {
  const ports = new Set<number | undefined>();
  const s = await flaky(t, 0, (req, res) => { ports.add(req.socket.remotePort); res.end('ok'); });
  const kept = line();
  for (let i = 0; i < 3; i++) { await (await untisFetch(s.url, {}, kept, 0)).text(); await new Promise((r) => setImmediate(r)); }
  assert.equal(ports.size, 1);
});
