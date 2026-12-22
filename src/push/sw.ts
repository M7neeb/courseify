/// <reference lib="webworker" />
// Part of the service worker (vite.config.ts puts it beside the offline cache).

import { openDB } from 'idb';
import { planWakes } from './config.ts';
import { wake, type Store } from './wake.ts';

declare const self: ServiceWorkerGlobalScope;

/** The app's own database, as it stands: only the app makes or upgrades it. */
async function withStore<T>(run: (store: Store) => Promise<T>): Promise<T> {
  // Without the app's database there is nothing to say, and an empty one must not be left behind.
  const db = await openDB('course-app', undefined, { upgrade: (_db, _old, _new, tx) => tx.abort() });
  try {
    return await run({ get: (key) => db.get('kv', key), put: (key, value) => db.put('kv', value, key).then(() => undefined) });
  } finally {
    db.close();
  }
}

const icon = new URL('pwa-192.png', self.registration.scope).href;

async function onPush(): Promise<void> {
  const { notes, wakes } = await withStore((store) => wake(store, new Date())).catch(() => ({ notes: [], wakes: [] }));
  if (notes.length === 0) {
    // Browsers insist on something being shown for every wake-up.
    const words = await withStore((store) => store.get('reminders')).catch(() => null) as { words?: { nothing?: string; nothingText?: string } } | null;
    await self.registration.showNotification(words?.words?.nothing ?? 'Courseify', { body: words?.words?.nothingText ?? '', tag: 'plain', icon, data: { href: '#/calendar' } });
  }
  for (const n of notes) await self.registration.showNotification(n.title, { body: n.body, tag: n.id, icon, data: { href: n.href } });
  const sub = await self.registration.pushManager.getSubscription();
  if (sub && wakes.length > 0) await planWakes(sub.toJSON(), wakes);
}

self.addEventListener('push', (event) => event.waitUntil(onPush()));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const href = new URL(String((event.notification.data as { href?: unknown } | null)?.href ?? '#/home'), self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((c) => c.url.startsWith(self.registration.scope));
      if (!open) return void (await self.clients.openWindow(href));
      open.postMessage({ open: href });
      await open.focus();
    })()
  );
});
