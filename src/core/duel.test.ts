import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUEL_ROUNDS, answer, answered, duelQuestions, over, pass, player, points, ready, startDuel, winner } from './duel.ts';
import type { Course } from './types.ts';

const courseWith = (lessons: number, perLesson: number) =>
  ({
    schemaVersion: 2,
    id: 'c',
    title: 'C',
    modules: [
      {
        id: 'm',
        title: 'M',
        lessons: Array.from({ length: lessons }, (_, l) => ({
          id: `l${l}`,
          title: `L${l}`,
          blocks: [{ id: `b${l}`, type: 'quiz', questions: Array.from({ length: perLesson }, (_, i) => ({ id: `q${l}-${i}`, kind: 'multiple-choice', prompt: 'Q', options: ['a', 'b'], answer: 0 })) }]
        }))
      }
    ]
  }) as unknown as Course;

test('a duel deals an even number of different questions, five rounds at most', () => {
  const qs = duelQuestions(courseWith(8, 3), 7);
  assert.equal(qs.length, DUEL_ROUNDS * 2);
  assert.equal(new Set(qs.map((q) => q.id)).size, qs.length);
});

test('a small course still fills the duel by taking more questions per lesson', () => {
  assert.equal(duelQuestions(courseWith(1, 12), 3).length, DUEL_ROUNDS * 2);
  assert.equal(duelQuestions(courseWith(2, 3), 3).length, 6);
});

test('too few questions means no duel', () => {
  assert.deepEqual(duelQuestions(courseWith(1, 5), 3), []);
});

test('players take turns, only the first answer counts, and the phone is passed between turns', () => {
  const qs = duelQuestions(courseWith(8, 3), 1);
  let d = startDuel(['Ann', 'Ben'], qs);
  assert.equal(d.handoff, true);
  assert.equal(answer(d, true), d, 'no answer before the player is ready');
  d = ready(d);
  assert.equal(player(d), 0);
  assert.equal(pass(d), d, 'cannot pass before answering');
  d = answer(d, false);
  d = answer(d, true);
  assert.equal(d.results[0], false);
  assert.ok(answered(d));
  d = pass(d);
  assert.equal(player(d), 1);
  assert.equal(d.handoff, true);
});

test('the player with more right answers wins; equal is a draw', () => {
  const qs = duelQuestions(courseWith(8, 3), 1);
  const play = (marks: boolean[]) => {
    let d = startDuel(['A', 'B'], qs);
    for (const m of marks) d = pass(answer(ready(d), m));
    return d;
  };
  const a = play([true, false, true, true, false, true, true, false, true, true]);
  assert.ok(over(a));
  assert.equal(points(a, 0), 4);
  assert.equal(points(a, 1), 3);
  assert.equal(winner(a), 0);
  assert.equal(winner(play(Array(10).fill(true))), null);
  assert.equal(winner(play([false, true, false, true, false, true, false, true, false, true])), 1);
  assert.equal(winner(startDuel(['A', 'B'], qs)), null);
});
