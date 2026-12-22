/** The server that wakes the device (server/push). It is given an address and times, nothing else. */
export const PUSH_URL = 'https://courseify-push.muneebmussawer.workers.dev';
/** Public half of the key the wake-ups are signed with. */
export const PUSH_KEY = 'BBj5EUTABvWO2bGfImoba6VfuiAss6Rj2gevzwzExfsSASct6X5HdCoM38juWuFTOj6K6vksMpVtSqprjlZDAxA';

export const planWakes = (sub: PushSubscriptionJSON, wakes: number[], go: typeof fetch = fetch): Promise<boolean> =>
  go(`${PUSH_URL}/plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sub: { endpoint: sub.endpoint, keys: sub.keys }, wakes }), keepalive: true, signal: AbortSignal.timeout(12_000) }).then((r) => r.ok, () => false);
