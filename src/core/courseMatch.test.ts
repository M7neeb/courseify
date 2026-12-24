import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseFor, coursesFor } from './courseMatch.ts';

const courses = [{ title: 'Physics 10', subject: 'Physics' }, { title: 'Netzwerke für IT', subject: 'IT-Systeme' }, { title: 'Wirtschaft', subject: 'WiSo' }, { title: 'Chess', subject: 'Chess' }];

test('a subject finds its course by subject, title or a whole word, and only when it is clear', () => {
  assert.equal(courseFor('physics', courses)?.title, 'Physics 10');
  assert.equal(courseFor('WiSo', courses)?.title, 'Wirtschaft');
  assert.equal(courseFor('IT', courses)?.title, 'Netzwerke für IT');
  assert.equal(courseFor('it-systeme', courses)?.title, 'Netzwerke für IT');
  // Not inside another word, not for nothing, not when two fit.
  assert.equal(courseFor('Wirt', courses), null);
  assert.equal(courseFor('', courses), null);
  assert.equal(courseFor('IT', [...courses, { title: 'IT 2', subject: 'IT 2' }]), null);
  assert.equal(courseFor('IT', [...courses, { title: 'Second', subject: 'IT' }])?.title, 'Second');
});

test('a short form and a long school name find the course too', () => {
  const list = [{ title: 'Rechtschreibung und Analyse', subject: 'Deutsch' }, { title: 'Funktionen', subject: 'Mathematik' }];
  assert.equal(courseFor('Deutsch/Kommunikation', list)?.subject, 'Deutsch');
  assert.equal(courseFor('D', list)?.subject, 'Deutsch');
  assert.equal(courseFor('Mathe GK 2', list)?.subject, 'Mathematik');
  assert.equal(courseFor('Lernfeld 5', list), null);
  assert.equal(coursesFor({ subject: 'Deutsch/Kommunikation', text: 'Aufsatz' }, list.map((c) => ({ ...c, modules: [] })) as never[]).length, 1);
});

test('courses that could help with a test, the best first', () => {
  const c = (title: string, subject: string, ...units: string[]) => ({ title, subject, modules: units.map((u, i) => ({ id: String(i), title: u, lessons: [] })) }) as never;
  const list = [c('Elektrotechnik kompakt', 'Elektrotechnik', 'Sinus'), c('Schaltungen', 'Technik', 'Reihenschaltung', 'Parallelschaltung'), c('Netze', 'Elektrotechnik', 'Reihenschaltung'), c('Chess', 'Chess', 'Klausur')] as { title: string; subject: string; modules: never[] }[];
  const titles = (subject: string, text: string) => coursesFor({ subject, text }, list).map((x) => x.title);
  assert.deepEqual(titles('Elektrotechnik', 'Klausur Reihenschaltung'), ['Netze', 'Elektrotechnik kompakt', 'Schaltungen']);
  assert.deepEqual(titles('Mathematik', 'Quadratische Reihenschaltung'), []);
  assert.deepEqual(titles('', 'Klausur'), []);
  assert.deepEqual(titles('Sport', 'Weitsprung'), []);
});
