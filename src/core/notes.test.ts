import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectNotes, filterNotes, notesText } from './notes.ts';
import { newProgress } from './progress.ts';
import type { Course } from './types.ts';

const lesson = (id: string, title: string) => ({ id, title, blocks: [] });
const course = (id: string) => ({ schemaVersion: 2, id, title: id, modules: [{ id: 'm1', title: 'Unit', lessons: [lesson('l1', 'Ohm'), lesson('l2', 'Kirchhoff'), lesson('l3', 'Power')] }] }) as unknown as Course;

const progress = {
  a: { ...newProgress('a'), notes: { l2: ' Knoten und Maschen ', l3: '   ', gone: 'lesson was removed' }, bookmarks: ['l1'], reflections: { l2: { explain: 'Water in pipes' } } },
  b: newProgress('b')
};
const all = collectNotes([course('a'), course('b'), course('c')], progress, (c) => c.title.toUpperCase());

test('notes come in lesson order, without empty ones, removed lessons or courses without notes', () => {
  assert.deepEqual(all, [
    {
      courseId: 'a',
      title: 'A',
      entries: [
        { lessonId: 'l1', lesson: 'Ohm', unit: 'Unit', saved: true },
        { lessonId: 'l2', lesson: 'Kirchhoff', unit: 'Unit', saved: false, note: 'Knoten und Maschen', explain: 'Water in pipes' }
      ]
    }
  ]);
});

test('the filter takes a kind and every word of the search', () => {
  const ids = (kind: 'all' | 'notes' | 'saved', q: string) => filterNotes(all, kind, q).flatMap((g) => g.entries.map((e) => e.lessonId));
  assert.deepEqual(ids('all', ''), ['l1', 'l2']);
  assert.deepEqual(ids('saved', ''), ['l1']);
  assert.deepEqual(ids('notes', ''), ['l2']);
  assert.deepEqual(ids('all', 'MASCHEN water'), ['l2']);
  assert.deepEqual(filterNotes(all, 'saved', 'maschen'), []);
});

test('the text file has a heading per course and lesson', () => {
  assert.equal(notesText(all, 'saved'), '# A\n\n## Ohm (saved)\n\n## Kirchhoff\n\nKnoten und Maschen\n\nWater in pipes\n');
});
