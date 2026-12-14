import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeProgress } from './progress.ts';

test('normalizeProgress preserves lesson and private question notes', () => {
  const progress = normalizeProgress({
    courseId: 'networking',
    notes: { lesson1: 'Remember the layers' },
    questionNotes: { q1: 'I mixed up TCP and UDP' }
  });

  assert.deepEqual(progress?.notes, { lesson1: 'Remember the layers' });
  assert.deepEqual(progress?.questionNotes, { q1: 'I mixed up TCP and UDP' });
});

test('normalizeProgress drops malformed note values', () => {
  const progress = normalizeProgress({
    courseId: 'networking',
    notes: { lesson1: 'Keep this', lesson2: 42 },
    questionNotes: { q1: false, q2: 'Keep this too' }
  });

  assert.deepEqual(progress?.notes, { lesson1: 'Keep this' });
  assert.deepEqual(progress?.questionNotes, { q2: 'Keep this too' });
});

test('normalizeProgress preserves unique string bookmarks and drops invalid entries', () => {
  const progress = normalizeProgress({ courseId: 'networking', bookmarks: ['lesson1', 'lesson1', 7, 'lesson2'] });
  assert.deepEqual(progress?.bookmarks, ['lesson1', 'lesson2']);
});

test('normalizeProgress keeps sound video spots and drops broken ones', () => {
  const progress = normalizeProgress({
    courseId: 'et',
    videos: {
      v1: { time: 81.5, watched: true, at: '2026-12-14T10:00:00.000Z' },
      v2: { time: 12, watched: 'yes', at: '2026-12-14T10:00:00.000Z' },
      v3: { time: -4, at: '2026-12-14T10:00:00.000Z' },
      v4: { time: 'soon', at: '2026-12-14T10:00:00.000Z' },
      v5: { time: 3 },
      v6: null
    }
  });
  assert.deepEqual(progress?.videos, {
    v1: { time: 81.5, watched: true, at: '2026-12-14T10:00:00.000Z' },
    v2: { time: 12, at: '2026-12-14T10:00:00.000Z' }
  });
});
