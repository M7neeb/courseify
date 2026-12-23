import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addTask, editTask, mergeTasks, readTasks } from './homework.ts';
import { newPhotoId, orphans, photoTime, readPhotos } from './photos.ts';
import { addNote, editNote, readSubjectNotes } from './subjectNotes.ts';

const now = new Date('2027-01-12T10:00:00Z');

test('ids are made, recognised and carry their time', () => {
  const id = newPhotoId(now);
  assert.deepEqual(readPhotos([id, id, 'x', 3, '../p']), [id]);
  assert.equal(photoTime(id), now.getTime());
  assert.equal(readPhotos(Array.from({ length: 9 }, () => newPhotoId(now))).length, 4);
  assert.deepEqual(readPhotos(null), []);
});

test('a note and a task keep their photos through saving, editing and joining', () => {
  const id = newPhotoId(now);
  const [note] = readSubjectNotes(JSON.parse(JSON.stringify(addNote([], { subject: 'ET', text: '', date: '2027-01-12', photos: [id] }, now))));
  assert.deepEqual(note!.photos, [id], 'a photo alone is a note');
  assert.deepEqual(readSubjectNotes(addNote([], { subject: 'ET', text: ' ', date: '2027-01-12' }, now)), []);
  assert.ok(!('photos' in editNote([note!], note!.id, { subject: 'ET', text: 'x', date: note!.date }, now)[0]!));

  const [task] = readTasks(JSON.parse(JSON.stringify(addTask([], { subject: 'M', text: 'S. 43', kind: 'homework', due: '2027-01-13', photos: [id] }, now))));
  assert.deepEqual(task!.photos, [id]);
  // The form does not know about photos, so what it saves must not lose them.
  const edited = editTask([task!], task!.id, { subject: 'M', text: 'S. 44', kind: 'homework', due: '2027-01-13' }, now);
  assert.deepEqual(edited[0]!.photos, [id]);
  assert.deepEqual(mergeTasks(edited, [task!], {})[0]!.photos, [id]);
});

test('a photo without its note goes after a day, not at once', () => {
  const [old, fresh, used] = [newPhotoId(new Date(now.getTime() - 2 * 86_400_000)), newPhotoId(now), newPhotoId(new Date(0))];
  assert.deepEqual(orphans([old, fresh, used], [{ photos: [used] }, {}], now.getTime()), [old]);
});
