import { test } from 'node:test';
import assert from 'node:assert/strict';
import relay from './vercel.ts';

test('after twenty calls in a minute an address has to wait, whatever it says about itself', async () => {
  // Too short a search, so nobody outside is asked.
  const ask = async (ip: string, claimed: string) => (await relay.fetch(new Request('https://school.test/untis/schools', { method: 'POST', headers: { Origin: 'https://m7neeb.github.io', 'x-real-ip': ip, 'CF-Connecting-IP': claimed }, body: '{"search":"x"}' }))).status;
  for (let i = 0; i < 20; i++) assert.equal(await ask('10.0.0.1', `10.9.9.${i}`), 200);
  assert.equal(await ask('10.0.0.1', '10.9.9.99'), 429);
  assert.equal(await ask('10.0.0.2', '10.0.0.1'), 200);
});
