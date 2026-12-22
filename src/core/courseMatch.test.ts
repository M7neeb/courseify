import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseFor } from './courseMatch.ts';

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
