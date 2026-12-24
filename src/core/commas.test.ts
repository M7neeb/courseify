import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commaMistakes, commaWords, gradeCommas, splitCommas, withCommas } from './commas.ts';
import { gradeAnswer } from './grade.ts';
import { validateCourse } from './validate.ts';
import type { Question } from './types.ts';

const q = (answer: string | string[]): Question => ({ id: 'q', kind: 'comma', prompt: 'Set the commas.', answer });
const SENTENCE = 'Der Film, den wir sahen, war langweilig, weil nichts passierte.';

test('a sentence is taken apart and put together again', () => {
  const { words, after } = splitCommas(SENTENCE);
  assert.deepEqual(after, [1, 4, 6]);
  assert.equal(words.join(' '), 'Der Film den wir sahen war langweilig weil nichts passierte.');
  assert.equal(withCommas(words, after), SENTENCE);
  assert.deepEqual(splitCommas('  3,5  Liter, bitte. '), { words: ['3,5', 'Liter', 'bitte.'], after: [1] });
});

test('only the right commas count, in any order', () => {
  assert.equal(gradeAnswer(q(SENTENCE), [6, 1, 4]), true);
  for (const wrong of [[1, 4], [1, 4, 6, 7], [], [2, 4, 6], null, 'x']) assert.equal(gradeAnswer(q(SENTENCE), wrong), false, JSON.stringify(wrong));
  assert.equal(gradeAnswer(q('Er ist größer als ich.'), []), true);
  assert.equal(gradeAnswer(q('Er ist größer als ich.'), [2]), false);
});

test('a comma that is free counts with and without', () => {
  const free = q(['Er las und sie schlief, weil es spät war.', 'Er las, und sie schlief, weil es spät war.']);
  assert.ok(gradeCommas(free, [4]) && gradeCommas(free, [1, 4]));
  assert.ok(!gradeCommas(free, [1]));
  // What is wrong is counted against the nearest solution.
  assert.deepEqual(commaMistakes(free, [1]), { right: [1, 4], missing: [4], extra: [] });
  assert.deepEqual(commaMistakes(q(SENTENCE), [1, 2]), { right: [1, 4, 6], missing: [4, 6], extra: [2] });
  assert.equal(commaWords(free)[0], 'Er');
});

test('the importer wants the same words in every solution', () => {
  const course = (answer: unknown) => ({ schemaVersion: 2, id: 'c', title: 'C', modules: [{ id: 'm', title: 'M', lessons: [{ id: 'l', title: 'L', blocks: [{ id: 'b', type: 'quiz', questions: [{ id: 'q', kind: 'comma', prompt: 'P', answer }] }] }] }] });
  const errors = (answer: unknown) => validateCourse(course(answer)).errors.filter((e) => e.includes('answer'));
  assert.deepEqual([errors(SENTENCE), errors(['Er las und sie schlief.', 'Er las, und sie schlief.'])], [[], []]);
  for (const bad of ['', 'Ja.', ['Er las, dann schlief er.', 'Sie las, dann schlief er.'], 5, []]) assert.ok(errors(bad).length > 0, JSON.stringify(bad));
});
