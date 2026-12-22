import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addNote, daysIn, editNote, mergeSubjectNotes, readSubjectNotes, testFor } from './subjectNotes.ts';
import type { Task } from './types.ts';

const TODAY = '2026-12-22';
const now = new Date('2026-12-22T12:00:00.000Z');

test('days are found however they are written, and a date without a year is the next one', () => {
  for (const [text, want] of [
    ['Klausur am 10.01.', ['2027-01-10']], ['am 10.1.27 schreiben', ['2027-01-10']], ['10. Januar', ['2027-01-10']], ['on 10 January 2027', ['2027-01-10']], ['the 3rd of March', ['2027-03-03']],
    ['2027-01-10', ['2027-01-10']], ['letzte Woche, 15.12.', ['2026-12-15']], ['31.02.', []], ['Kapitel 3.2 und 4.1', []], ['Seite 12, 5 Aufgaben', []], ['vom 5.1. bis 7.1.', ['2027-01-05', '2027-01-07']]
  ] as const) assert.deepEqual(daysIn(text, TODAY), want, text);
});

const exam = (id: string, subject: string, due: string, more: Partial<Task> = {}): Task => ({ id, subject, text: '', kind: 'test', due, createdAt: now.toISOString(), changedAt: now.toISOString(), ...more });

test('a note finds the test it speaks of', () => {
  const tasks = [exam('late', 'ET', '2027-01-25'), exam('next', 'ET', '2027-01-10'), exam('other', 'Mathe', '2027-01-10'), exam('hw', 'ET', '2027-01-10', { kind: 'homework' })];
  const find = (subject: string, text: string) => testFor({ subject, text }, tasks, TODAY)?.id ?? null;
  assert.equal(find('ET', 'Herr K.: Reihenschaltung kommt am 25.01. dran'), 'late');
  assert.equal(find('ET', 'Teacher said resistors are on the test'), 'next');
  assert.equal(find('Mathematik', 'on the test on 10.01.'), 'other');
  // A day without a test, and a note that isn't about one.
  assert.equal(find('ET', 'Test am 12.01.'), null);
  assert.equal(find('ET', 'Bring a calculator'), null);
  assert.equal(find('', 'test'), null);
});

test('notes are saved whole, changed, and a deleted one stays away', () => {
  const [note] = addNote([], { subject: ' ET ', text: ' Ohm ', date: TODAY, test: 'next' }, now);
  assert.deepEqual([note!.subject, note!.text, note!.test], ['ET', 'Ohm', 'next']);
  assert.deepEqual(readSubjectNotes([note, null, { ...note, id: 'x', text: ' ' }, { ...note, id: 'y', date: 'soon' }]), [note]);
  assert.equal(editNote([note!], note!.id, { subject: 'ET', text: 'Ohm', date: TODAY }, now)[0]!.test, undefined);
  assert.deepEqual(mergeSubjectNotes([note!], [], { [`snote:${note!.id}`]: '2026-12-23T00:00:00.000Z' }), []);
});
