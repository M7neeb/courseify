import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clipBytes, clipKey, clipText, speakerKey, splitClips } from './clips.ts';
import { storage } from './storage.ts';
import type { Course } from './types.ts';

const course = { schemaVersion: 2, id: 'a1', title: 'A1', voice: 'de-DE', modules: [] } as Course;

test('a text finds its recording whatever its capitals, spaces and end; a question stays a question', () => {
  assert.equal(clipKey('  Guten\u00a0 Tag! '), 'guten tag');
  assert.equal(clipKey('\u2066Guten Tag.\u2069'), 'guten tag');
  assert.equal(clipKey('scho\u0308n'), clipKey('schön'));
  assert.notEqual(clipKey('Du kommst.'), clipKey('Du kommst?'));
  assert.notEqual(speakerKey('Ali', 'Ja.'), speakerKey('Sara', 'Ja.'));
  assert.equal(clipKey(' … '), '');
});

test('the recordings leave the course, which remembers how many it had', () => {
  const split = splitClips({ ...course, clips: { 'guten tag': 'QUJD', leer: '', falsch: 3 } } as unknown as Course);
  assert.deepEqual(split.clips, { 'guten tag': 'QUJD' });
  assert.equal(split.course.clipCount, 1);
  assert.ok(!('clips' in split.course));
  assert.equal(splitClips(course).course, course);
  assert.deepEqual(splitClips({ ...course, clips: [] } as unknown as Course), { course, clips: null });
});

test('every byte survives the way into a course file and back', () => {
  const bytes = Uint8Array.from({ length: 100_000 }, (_, i) => (i * 7) % 256);
  assert.deepEqual(clipBytes(clipText(bytes)), bytes);
});

test('a new version replaces a course’s recordings and leaves the other courses alone', async () => {
  await storage.saveClips('a1', { alt: 'QUJD', tag: 'QUJD' });
  await storage.saveClips('a10', { tag: 'REVG' });
  await storage.saveClips('a1', { tag: 'R0hJ' });
  assert.deepEqual(await storage.clipKeys(), [['a1', 'tag'], ['a10', 'tag']]);
  assert.deepEqual(await storage.exportClips('a1'), { tag: 'R0hJ' });
  // A broken file must not cost the recordings that were there.
  await assert.rejects(storage.saveClips('a1', { neu: 'QUJD', kaputt: '%%%' }));
  assert.deepEqual(await storage.exportClips('a1'), { tag: 'R0hJ' });
  await storage.deleteClips('a1');
  assert.deepEqual(await storage.clipKeys(), [['a10', 'tag']]);
  assert.equal(await storage.exportClips('a1'), null);
});
