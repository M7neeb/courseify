import { expect, test, type Page } from '@playwright/test';

const PUSH = 'https://courseify-push.muneebmussawer.workers.dev';

test.use({ serviceWorkers: 'allow' });

/** A browser without a push service of its own: the subscription is made up, the rest is real. */
async function setup(page: Page) {
  const calls: { path: string; body: { wakes?: number[] } }[] = [];
  await page.context().route(`${PUSH}/**`, (route) => {
    calls.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() });
    return route.fulfill({ json: { ok: true }, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.addInitScript(() => {
    const KEY = 'test:subscribed';
    const sub = { toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } }), unsubscribe: async () => (localStorage.removeItem(KEY), true) } as unknown as PushSubscription;
    PushManager.prototype.subscribe = async () => (localStorage.setItem(KEY, '1'), sub);
    PushManager.prototype.getSubscription = async () => (localStorage.getItem(KEY) ? sub : null);
    Object.defineProperty(navigator, 'standalone', { value: true });
  });
  return calls;
}

test('reminders: turned on they follow the plan, and a push with the app closed shows the day', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium lets a test deliver a push.');
  await context.grantPermissions(['notifications']);
  const calls = await setup(page);
  // The evening reminder is due right now.
  const now = new Date();
  const at = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12);
  const due = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

  await page.goto('./#/homework');
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.evaluate(
    ([due]) =>
      new Promise<void>((done) => {
        const open = indexedDB.open('course-app');
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          const stamp = new Date().toISOString();
          tx.objectStore('kv').put([{ id: 't1', subject: 'Maths', text: 'Functions', kind: 'test', due, createdAt: stamp, changedAt: stamp }], 'tasks');
          tx.oncomplete = () => (open.result.close(), done());
        };
      }),
    [due] as const
  );
  await page.goto('./#/settings');
  await page.reload();
  await page.getByRole('button', { name: 'Turn on reminders' }).click();
  await expect(page.getByText('Reminders are on for this device.')).toBeVisible();
  const box = page.locator('#settings-reminders');
  await box.getByLabel('Time in the evening').fill(at);
  await expect.poll(() => calls.filter((c) => c.path === '/plan').length).toBeGreaterThan(1);
  expect(JSON.stringify(calls)).not.toContain('Maths');

  // It stays on after closing the app.
  await page.reload();
  await expect(page.getByText('Reminders are on for this device.')).toBeVisible();
  await expect(box.getByLabel('Time in the evening')).toHaveValue(at);

  const cdp = await context.newCDPSession(page);
  const registrationId = await new Promise<string>((done) => {
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => registrations[0] && done(registrations[0].registrationId));
    void cdp.send('ServiceWorker.enable');
  });
  const origin = new URL(page.url()).origin;
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body]));
  await cdp.send('ServiceWorker.deliverPushMessage', { origin, registrationId, data: '' });
  await expect.poll(shown).toHaveLength(1);
  const [title, body] = (await shown())[0]!;
  expect(title).toBe('Tomorrow: no school');
  // What is left to study today follows, unless the day is over.
  expect(body).toMatch(/^Test: Maths: Functions(\nStill to study: Maths: Functions, \d+ min)?$/);

  // A timer wakes the phone at its end: the app itself stands still while it is locked.
  await page.goto('./#/focus');
  const started = Date.now();
  await page.getByRole('button', { name: '25 min', exact: true }).click();
  const near = (n: number) => Math.abs(n - started - 25 * 60_000) < 10_000;
  await expect.poll(() => calls.at(-1)?.body.wakes?.some(near)).toBe(true);
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect.poll(() => calls.at(-1)?.body.wakes?.some(near)).toBe(false);
  await page.goto('./#/settings');

  await page.getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByRole('button', { name: 'Turn on reminders' })).toBeVisible();
  await expect.poll(() => calls.at(-1)?.path).toBe('/forget');
  // A change that was still on its way must not sign the device up again.
  await page.waitForTimeout(2500);
  expect(calls.at(-1)?.path).toBe('/forget');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Turn on reminders' })).toBeVisible();
});

test('reminders: an iPhone browser tab says how to get them', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X)' }));
  await page.goto('./#/settings');
  await expect(page.locator('#settings-reminders')).toContainText('Add to Home Screen');
  await expect(page.getByRole('button', { name: 'Turn on reminders' })).toHaveCount(0);
});
