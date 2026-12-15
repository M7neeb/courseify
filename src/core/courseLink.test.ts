import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LINK_MAX, courseLink, decodeCourse, encodeCourse } from './courseLink.ts';
import type { Course } from './types.ts';

const course = {
  schemaVersion: 2,
  id: 'c1',
  title: 'Grüße & Umlaute: äöü ß',
  modules: [{ id: 'm', title: 'M', lessons: [{ id: 'l', title: 'L', blocks: [{ id: 'b', type: 'text', markdown: 'x'.repeat(5000) }] }] }]
} as unknown as Course;

test('a course survives the trip through a link, umlauts included', async () => {
  const data = await encodeCourse(course);
  assert.match(data, /^[A-Za-z0-9_-]+$/, 'only characters that are safe in a link');
  assert.ok(data.length < 1000, 'repeated text compresses');
  assert.deepEqual(await decodeCourse(data), course);
});

test('the link keeps the app address and replaces any route', async () => {
  const link = await courseLink(course, 'https://example.org/courseify/#/library');
  assert.ok(link?.startsWith('https://example.org/courseify/#/add/'));
  assert.deepEqual(await decodeCourse(link!.split('#/add/')[1]), course);
});

test('a cut-off or made-up link gives null, not an error', async () => {
  const data = await encodeCourse(course);
  assert.equal(await decodeCourse(data.slice(0, data.length / 2)), null);
  assert.equal(await decodeCourse('not a course!'), null);
});

test('a course too big for a link gets no link', async () => {
  // Random text barely compresses.
  let noise = '';
  for (let i = 0; i < LINK_MAX; i++) noise += String.fromCharCode(33 + Math.floor(Math.random() * 90));
  const big = { ...course, modules: [{ id: 'm', title: noise, lessons: [] }] } as unknown as Course;
  assert.equal(await courseLink(big, 'https://example.org/'), null);
});
