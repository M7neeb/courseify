import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seededRng } from '../drills.ts';
import { readIq } from '../iq/syncIq.ts';
import { FACTS } from './facts.ts';
import { pickFacts, summary, SURE_QUESTIONS, type SureAnswer, type SureRun } from './sure.ts';

const answers = (...groups: [sure: number, right: number, wrong: number][]): SureAnswer[] =>
  groups.flatMap(([sure, right, wrong]) => Array.from({ length: right + wrong }, (_, i) => ({ q: `${sure}-${i}`, sure, right: i < right })));

test('the questions are complete in both languages, with two different answers', () => {
  assert.equal(new Set(FACTS.map((f) => f.id)).size, FACTS.length);
  assert.ok(FACTS.length >= 2 * SURE_QUESTIONS, String(FACTS.length));
  for (const f of FACTS) {
    for (const lang of ['en', 'de'] as const) {
      for (const text of [f.ask[lang], f.right[lang], f.wrong[lang], f.why[lang]]) assert.equal(text, text.trim(), f.id);
      assert.ok(f.ask[lang] && f.right[lang] && f.wrong[lang] && f.why[lang], f.id);
      assert.notEqual(f.right[lang], f.wrong[lang], f.id);
    }
  }
});

test('a second run asks only new questions, a third the ones seen longest ago', () => {
  const run = (n: number, picked: { id: string }[]): SureRun => ({ id: `s${n}`, at: `2026-12-0${n}T10:00:00.000Z`, answers: picked.map((p) => ({ q: p.id, sure: 50, right: true })) });
  const first = pickFacts([], seededRng(1));
  assert.equal(new Set(first.map((f) => f.id)).size, SURE_QUESTIONS);
  const second = pickFacts([run(1, first)], seededRng(2));
  assert.equal(second.filter((f) => first.some((x) => x.id === f.id)).length, 0);
  const third = pickFacts([run(2, second), run(1, first)], seededRng(3));
  assert.equal(third.filter((f) => second.some((x) => x.id === f.id)).length, 2 * SURE_QUESTIONS - FACTS.length);
  assert.ok(new Set(Array.from({ length: 40 }, (_, i) => pickFacts([], seededRng(i))[0]!.rightFirst)).size === 2);
});

test('the verdict needs more than chance: a small gap is a good fit, a middling one stays open', () => {
  assert.equal(summary(answers([50, 5, 5], [70, 7, 3], [100, 10, 0])).verdict, 'fits');
  assert.equal(summary(answers([70, 18, 12])).verdict, 'unclear');
  assert.equal(summary(answers([50, 18, 12])).verdict, 'unclear');
  assert.equal(summary(answers([90, 6, 4], [100, 13, 7])).verdict, 'over');
  assert.equal(summary(answers([50, 9, 1], [60, 18, 2])).verdict, 'under');
  assert.equal(summary(answers([90, 26, 4])).verdict, 'fits');
  assert.equal(summary(answers([100, 29, 1])).verdict, 'fits');
  assert.equal(summary(answers([100, 24, 6])).verdict, 'over');
});

test('the summary counts each level', () => {
  const s = summary(answers([60, 3, 2], [100, 4, 1]));
  assert.deepEqual([s.sure, s.right, s.count], [80, 70, 10]);
  assert.deepEqual(s.levels, [{ sure: 60, right: 3, count: 5 }, { sure: 100, right: 4, count: 5 }]);
  assert.equal(summary([]).count, 0);
});

test('saved runs are read back, broken ones are left out', () => {
  const run: SureRun = { id: 'a', at: '2026-12-22T10:00:00.000Z', answers: [{ q: 'rome', sure: 70, right: true }] };
  const read = readIq({ attempts: [], seen: [], sure: [run, { id: 'b', at: 'x' }, { ...run, id: 'c', answers: [{ q: 1 }] }] });
  assert.deepEqual(read.sure, [run]);
});
