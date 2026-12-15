import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseTransitionName, navDirection } from './navMotion.ts';

test('going into a course slides forward, coming back slides back, sideways crossfades', () => {
  assert.equal(navDirection({ name: 'home' }, { name: 'unit', courseId: 'c', moduleId: 'm' }), 'forward');
  assert.equal(navDirection({ name: 'unit', courseId: 'c', moduleId: 'm' }, { name: 'player', courseId: 'c' }), 'forward');
  assert.equal(navDirection({ name: 'player', courseId: 'c' }, { name: 'home' }), 'back');
  assert.equal(navDirection({ name: 'home' }, { name: 'library' }), 'same');
  assert.equal(navDirection({ name: 'settings' }, { name: 'settings', courseId: 'c' }), 'forward');
});

test('a course id always makes a valid, distinct transition name', () => {
  assert.equal(courseTransitionName('it-systeme'), 'course-it-systeme');
  assert.match(courseTransitionName('a b/ü.1'), /^course-[A-Za-z0-9_-]+$/);
  assert.notEqual(courseTransitionName('a'), courseTransitionName('b'));
});
