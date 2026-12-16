import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Course } from './types.ts';
import { clipFiles, courseClips, isSaved, removeClip, saveClip, streamSource, VIDEO_CACHE } from './offlineVideo.ts';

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

test('a course lists the files of the clips it ships, not linked ones', () => {
  const course = {
    schemaVersion: 2,
    id: 'c',
    title: 'C',
    version: 1,
    modules: [
      {
        id: 'm1',
        title: 'M1',
        lessons: [
          {
            id: 'l1',
            title: 'L1',
            blocks: [
              { id: 'a', type: 'video', src: 'videos/a.mp4', poster: 'videos/a.jpg', captions: 'videos/a.vtt' },
              { id: 'b', type: 'video', src: 'https://cdn.example.org/b.mp4' },
              { id: 'y', type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' },
              { id: 'c', type: 'video', src: 'videos/c.mp4', poster: '../c.jpg' },
              { id: 't', type: 'text', markdown: 'Hi', src: 'videos/t.mp4' }
            ]
          }
        ]
      }
    ]
  } as unknown as Course;
  assert.deepEqual(courseClips(course), [['videos/a.mp4', 'videos/a.jpg', 'videos/a.vtt'], ['videos/c.mp4']]);
});

test('a clip that is not saved streams from an address the service worker skips', () => {
  assert.equal(streamSource('videos/et/m1-l0.mp4'), 'videos/et/m1-l0.mp4?stream');
  assert.equal(streamSource('videos/a.mp4?v=2'), 'videos/a.mp4?v=2&stream');
  // Clips from other sites are never handled by the worker anyway.
  assert.equal(streamSource('https://example.com/a.mp4'), 'https://example.com/a.mp4');
});
