import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allQuestions, fixQuestionsPrompt, replaceQuestions, reportedQuestions, slippingPrompt, slippingQuestions } from './reports.ts';
import { analyzeImport, applyQuestions } from './import.ts';
import type { Course, CourseMastery, Question } from './types.ts';

const course = JSON.parse(readFileSync(new URL('../../examples/sample-course.json', import.meta.url), 'utf8')) as Course;

test('reported questions are found with where they are, and the prompt asks for the import shape', () => {
  const first = allQuestions(course)[0]!;
  const reported = reportedQuestions(course, { [first.question.id]: { reason: 'wrong', note: 'should be B', at: '2026-10-22' }, missing: { reason: 'typo', at: 'x' } });
  assert.equal(reported.length, 1);
  assert.ok(reported[0]!.where.includes('/'));
  const prompt = fixQuestionsPrompt(course, reported);
  assert.ok(prompt.includes(first.question.id));
  assert.ok(prompt.includes('should be B'));
  assert.ok(prompt.includes(`{"courseId": "${course.id}", "questions": [`));
});

test('corrected questions replace the old ones by id, and unknown ids are refused', () => {
  const first = allQuestions(course)[0]!.question;
  const fixed: Question = { ...first, explanation: 'Corrected explanation.' };
  const { course: next, missing } = replaceQuestions(course, [fixed]);
  assert.deepEqual(missing, []);
  assert.equal(allQuestions(next)[0]!.question.explanation, 'Corrected explanation.');
  // The original course is untouched.
  assert.notEqual(allQuestions(course)[0]!.question.explanation, 'Corrected explanation.');
  const refused = applyQuestions(course, [{ ...fixed, id: 'nope' }]);
  assert.equal(refused.ok, false);
  assert.ok(refused.errors[0]!.includes('nope'));
});

test('the import recognises corrected questions and checks them', () => {
  const first = allQuestions(course)[0]!.question;
  const ok = analyzeImport(JSON.stringify({ courseId: course.id, questions: [first] }));
  assert.equal(ok.kind, 'questions');
  if (ok.kind === 'questions') assert.equal(ok.courseId, course.id);
  const bad = analyzeImport(JSON.stringify({ courseId: course.id, questions: [{ id: 'x', kind: 'multiple-choice', prompt: 'p' }] }));
  assert.equal(bad.kind, 'error');
});

test('slipping questions carry their lapses and the wrong answers in words, newest first', () => {
  const all = allQuestions(course).map((e) => e.question);
  const mc = all.find((q) => q.kind === 'multiple-choice' && q.options && q.options.length >= 3)!;
  const other = all.find((q) => q.id !== mc.id)!;
  const log = (given: unknown, correct = false, at = '2026-12-01T10:00:00Z') => ({ questionId: mc.id, skillId: 's', moduleId: null, given, correct, at });
  const mastery: CourseMastery = {
    courseId: course.id,
    skills: {},
    updatedAt: '2026-12-01',
    mistakes: [log(1), log(2), log(1), log(0, true), log(2), log('typed')],
    cards: {
      [mc.id]: { questionId: mc.id, skillId: 's', due: '', stability: 1, difficulty: 5, scheduledDays: 1, reps: 9, lapses: 4, state: 3 },
      [other.id]: { questionId: other.id, skillId: 's', due: '', stability: 1, difficulty: 5, scheduledDays: 1, reps: 9, lapses: 6, state: 3 }
    }
  };
  const list = slippingQuestions(course, mastery, [mc.id, other.id, 'gone']);
  assert.deepEqual(list.map((e) => e.question.id), [other.id, mc.id], 'most forgotten first, unknown ids dropped');
  const entry = list[1]!;
  assert.equal(entry.lapses, 4);
  // Distinct, newest first, at most three; the right answer is not among them.
  assert.deepEqual(entry.wrongAnswers, ['"typed"', `"${mc.options![2]}"`, `"${mc.options![1]}"`]);
  const prompt = slippingPrompt(course, list);
  assert.ok(prompt.includes(`What I answered instead: "typed"; "${mc.options![2]}"`));
  assert.ok(prompt.includes('Forgotten 4 times'));
  assert.ok(prompt.includes('Keep every "id", "kind", "skillId" and "variantGroup"'));
  assert.equal(slippingPrompt(course, []), '');
});

test('the rewritten questions import over the old ones and keep their ids', () => {
  const mc = allQuestions(course).find((e) => e.question.kind === 'multiple-choice')!.question;
  const prompt = slippingPrompt(course, slippingQuestions(course, undefined, [mc.id]));
  // A chat reply in the shape the prompt asks for.
  const reply = '```json\n' + JSON.stringify({ courseId: course.id, questions: [{ ...mc, explanation: 'Picture a post office.' }] }) + '\n```';
  assert.ok(prompt.includes(`{"courseId": "${course.id}", "questions": [`));
  const analysis = analyzeImport(reply);
  assert.equal(analysis.kind, 'questions');
  if (analysis.kind !== 'questions') return;
  const applied = applyQuestions(course, analysis.questions);
  assert.ok(applied.ok);
  const after = allQuestions(applied.course!);
  assert.equal(after.find((e) => e.question.id === mc.id)!.question.explanation, 'Picture a post office.');
  assert.deepEqual(after.map((e) => e.question.id), allQuestions(course).map((e) => e.question.id));
});
