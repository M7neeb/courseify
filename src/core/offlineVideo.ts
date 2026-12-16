// Lesson clips are too big for the app's own download, so each one is kept for offline use only
// when the learner asks. The service worker answers from this cache (also for the seek requests a
// video makes), so a saved clip plays without a connection.

import type { Course } from './types.ts';
import { captionSource, clipSource, posterSource } from './videoCheckpoints.ts';

export const VIDEO_CACHE = 'videos';

/**
 * A clip that is not saved plays from this address, which the service worker leaves alone
 * (see vite.config.ts). Firefox and Safari stall or fail when a worker sits between a video and
 * its range requests, so only saved clips go through it, and those are answered from the cache.
 */
export function streamSource(src: string): string {
  if (/^https:/i.test(src)) return src;
  return `${src}${src.includes('?') ? '&' : '?'}stream`;
}

/** The files that make up a clip: the video and, when there are any, its poster and subtitles. */
export function clipFiles(...paths: (string | null | undefined)[]): string[] {
  return paths.filter((p): p is string => typeof p === 'string' && p !== '');
}

function absolute(path: string, base: string): string {
  return new URL(path, base).href;
}

function store(): CacheStorage | null {
  return typeof caches === 'undefined' ? null : caches;
}

/** True when every file of the clip is in the offline cache. */
export async function isSaved(paths: string[], base: string, storage: CacheStorage | null = store()): Promise<boolean> {
  if (!storage || paths.length === 0) return false;
  const cache = await storage.open(VIDEO_CACHE);
  for (const path of paths) {
    if (!(await cache.match(absolute(path, base)))) return false;
  }
  return true;
}

/** Downloads the clip's files whole and keeps them. Nothing is kept unless every file arrives. */
export async function saveClip(paths: string[], base: string, storage: CacheStorage | null = store(), get: typeof fetch = fetch): Promise<void> {
  if (!storage) throw new Error('no cache');
  const files: [string, Response][] = [];
  for (const path of paths) {
    const url = absolute(path, base);
    const res = await get(url, { cache: 'no-store' });
    // A partial (206) answer cannot stand in for the whole file.
    if (res.status !== 200) throw new Error(`${res.status} ${url}`);
    files.push([url, res]);
  }
  const cache = await storage.open(VIDEO_CACHE);
  for (const [url, res] of files) await cache.put(url, res);
  // Ask the browser not to clear saved clips when space runs low.
  void navigator.storage?.persist?.().catch(() => false);
}

export async function removeClip(paths: string[], base: string, storage: CacheStorage | null = store()): Promise<void> {
  if (!storage) return;
  const cache = await storage.open(VIDEO_CACHE);
  for (const path of paths) await cache.delete(absolute(path, base));
}

/** Whether this browser can keep clips at all (it needs the Cache API and a service worker). */
export function canSaveClips(): boolean {
  return store() !== null && typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

/** The files of every clip that ships with the course, one list per clip. */
export function courseClips(course: Course): string[][] {
  const out: string[][] = [];
  for (const mod of course.modules ?? []) {
    for (const lesson of mod.lessons ?? []) {
      for (const block of lesson.blocks ?? []) {
        const src = block.type === 'video' ? clipSource(block.src) : null;
        if (!src || /^https:/i.test(src)) continue;
        out.push(clipFiles(src, posterSource(block.poster), captionSource(block.captions)));
      }
    }
  }
  return out;
}
