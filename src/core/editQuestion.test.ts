import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEdit, editValues, findQuestion, isEditable } from './editQuestion.ts';
import type { Course, Question } from './types.ts';

const course = () =>
  ({
    schemaVersion: 2,
    id: 'c',
    title: 'C',
    modules: [
      {
        id: 'm1',
        title: 'M',
        lessons: [
          {
            id: 'l1',
            title: 'L',
            blocks: [
              {
                id: 'b1',
                type: 'quiz',
                questions: [
                  { id: 'q1', kind: 'multiple-choice', prompt: 'Capital of France?', options: ['Paris', 'Lyon'], answer: 1, explanation: 'Wrong one.', i18n: { de: { prompt: 'Hauptstadt von Frankreich?', options: ['Paris', 'Lyon'] } } },
                  { id: 'q2', kind: 'short-answer', prompt: 'Unit of resistance?', answer: ['ohm'] },
                  { id: 'q3', kind: 'matching', prompt: 'Match', pairs: [{ left: 'a', right: 'b' }, { left: 'c', right: 'd' }] }
                ]
              }
            ]
          }
        ],
        test: { id: 'm1-test', type: 'module-test', questions: [{ id: 'qt', kind: 'true-false', prompt: 'Sky is green.', answer: true }] }
      }
    ]
  }) as unknown as Course;

test('a wrong answer key is fixed and the rest of the question stays', () => {
  const c = course();
  const values = editValues(findQuestion(c, 'q1')!, 'en');
  assert.deepEqual(values, { prompt: 'Capital of France?', options: ['Paris', 'Lyon'], answer: 1, explanation: 'Wrong one.' });
  const r = applyEdit(c, 'q1', 'en', { ...values, answer: 0, explanation: 'Paris is the capital.' });
  assert.ok(r.ok);
  const q = findQuestion(r.course, 'q1')!;
  assert.equal(q.answer, 0);
  assert.equal(q.explanation, 'Paris is the capital.');
  assert.equal(findQuestion(c, 'q1')!.answer, 1, 'the original course is not changed');
});

test('an edit in German changes the German text and leaves the English text alone', () => {
  const r = applyEdit(course(), 'q1', 'de', { prompt: 'Welche Stadt ist die Hauptstadt Frankreichs?', options: ['Paris', 'Lyon'], answer: 0, explanation: '' });
  assert.ok(r.ok);
  const q = findQuestion(r.course, 'q1')!;
  assert.equal(q.i18n!.de.prompt, 'Welche Stadt ist die Hauptstadt Frankreichs?');
  assert.equal(q.prompt, 'Capital of France?');
  // No German answer of its own, so the shared answer changes.
  assert.equal(q.answer, 0);
  assert.equal(q.explanation, undefined, 'an emptied explanation is removed');
});

test('unit test questions can be edited too', () => {
  const r = applyEdit(course(), 'qt', 'en', { prompt: 'The sky is green.', answer: false, explanation: '' });
  assert.ok(r.ok);
  assert.equal(findQuestion(r.course, 'qt')!.answer, false);
});

test('empty prompts, empty options and other kinds are refused', () => {
  const c = course();
  assert.deepEqual(applyEdit(c, 'q1', 'en', { prompt: ' ', options: ['a', 'b'], answer: 0, explanation: '' }), { ok: false, error: 'prompt' });
  assert.deepEqual(applyEdit(c, 'q1', 'en', { prompt: 'x', options: ['a', ''], answer: 0, explanation: '' }), { ok: false, error: 'options' });
  assert.deepEqual(applyEdit(c, 'q3', 'en', { prompt: 'x', answer: 0, explanation: '' }), { ok: false, error: 'kind' });
  assert.deepEqual(applyEdit(c, 'nope', 'en', { prompt: 'x', answer: 0, explanation: '' }), { ok: false, error: 'missing' });
  assert.equal(isEditable({ kind: 'code' } as Question), false);
});

test('a broken answer is caught by the course check', () => {
  const r = applyEdit(course(), 'q1', 'en', { prompt: 'x', options: ['a', 'b'], answer: 5, explanation: '' });
  assert.equal(r.ok, false);
});

test('the edit form can be filled from live app data, which cannot be structured-cloned', () => {
  // App state wraps courses in proxies; structuredClone throws on them.
  const live = <T extends object>(o: T): T => new Proxy(o, {});
  const q = live({
    id: 'm', kind: 'multi', prompt: 'Pick two', options: ['a', 'b', 'c'], answer: live([0, 2])
  } as unknown as Question);
  const values = editValues(q, 'en');
  assert.deepEqual(values.answer, [0, 2]);
  // The form gets its own copy: editing it leaves the course alone.
  (values.answer as number[]).push(1);
  assert.deepEqual(q.answer, [0, 2]);
});
