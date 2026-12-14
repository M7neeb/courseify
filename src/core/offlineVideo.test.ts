import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clipFiles, isSaved, removeClip, saveClip, VIDEO_CACHE } from './offlineVideo.ts';

/** A small in-memory stand-in for the browser's CacheStorage. */
function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const storage = {
    async open(name: string) {
      const map = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, map);
      return {
        async match(url: string) {
          return map.get(url);
        },
        async put(url: string, res: Response) {
          map.set(url, res);
        },
        async delete(url: string) {
          return map.delete(url);
        }
      };
    }
  } as unknown as CacheStorage;
  return { storage, stores };
}

const BASE = 'https://example.org/app/#/course/x/l1';

test('a clip is saved whole, found again, and removed', async () => {
  const { storage, stores } = fakeCaches();
  const files = clipFiles('videos/a.mp4', 'videos/a.jpg', undefined, null, 'videos/a.vtt');
  assert.deepEqual(files, ['videos/a.mp4', 'videos/a.jpg', 'videos/a.vtt']);
  assert.equal(await isSaved(files, BASE, storage), false);

  const asked: string[] = [];
  const get = (async (url: string) => {
    asked.push(url);
    return new Response('x', { status: 200 });
  }) as typeof fetch;
  await saveClip(files, BASE, storage, get);
  assert.deepEqual(asked, ['https://example.org/app/videos/a.mp4', 'https://example.org/app/videos/a.jpg', 'https://example.org/app/videos/a.vtt']);
  assert.equal(stores.get(VIDEO_CACHE)?.size, 3);
  assert.equal(await isSaved(files, BASE, storage), true);

  await removeClip(files, BASE, storage);
  assert.equal(await isSaved(files, BASE, storage), false);
});

test('nothing is kept when one file of the clip does not arrive whole', async () => {
  const { storage, stores } = fakeCaches();
  const get = (async (url: string) => new Response('x', { status: url.endsWith('.vtt') ? 404 : url.endsWith('.mp4') ? 200 : 206 })) as typeof fetch;
  await assert.rejects(saveClip(['videos/a.mp4', 'videos/a.jpg'], BASE, storage, get));
  await assert.rejects(saveClip(['videos/a.mp4', 'videos/a.vtt'], BASE, storage, get));
  assert.equal(stores.get(VIDEO_CACHE)?.size ?? 0, 0);
  assert.equal(await isSaved(['videos/a.mp4'], BASE, null), false);
});
