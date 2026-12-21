import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishPersonality, openPage, rate, sameAnswers, startPersonality, STATEMENTS, TRAITS, traitScores } from './personality.ts';

const NOW = new Date('2026-12-22T00:00:00.000Z');
const fill = (value: (i: number) => number) => STATEMENTS.reduce((r, _, i) => rate(r, i, value(i)), startPersonality(NOW, () => 0.5));

test('fifty different statements, ten per trait, in two languages', () => {
  assert.equal(STATEMENTS.length, 50);
  for (const trait of TRAITS) assert.equal(STATEMENTS.filter((s) => s.trait === trait).length, 10);
  assert.equal(new Set(STATEMENTS.map((s) => s.en)).size, 50);
  assert.equal(new Set(STATEMENTS.map((s) => s.de)).size, 50);
});

test('the key follows the published scales: reversed statements per trait', () => {
  const reversed = TRAITS.map((t) => STATEMENTS.filter((s) => s.trait === t && s.key === -1).length);
  assert.deepEqual(reversed, [5, 4, 4, 8, 3]);
});

test('reversed statements are turned round before averaging', () => {
  const keen = fill((i) => (STATEMENTS[i].key === 1 ? 5 : 1));
  assert.ok(traitScores(keen).every((s) => s.mean === 5 && s.level === 'high'));
  const never = fill((i) => (STATEMENTS[i].key === 1 ? 1 : 5));
  assert.ok(traitScores(never).every((s) => s.mean === 1 && s.level === 'low'));
  assert.ok(traitScores(fill(() => 3)).every((s) => s.mean === 3 && s.level === 'middle'));
});

test('it finishes only when every statement is answered, and then stays as it is', () => {
  let r = startPersonality(NOW, () => 0.5);
  assert.equal(openPage(r), 0);
  for (let i = 0; i < 49; i++) r = rate(r, i, 4);
  assert.equal(openPage(r), 4);
  assert.equal(finishPersonality(r, NOW).finishedAt, undefined);
  r = finishPersonality(rate(r, 49, 2), NOW);
  assert.equal(r.finishedAt, NOW.toISOString());
  assert.equal(rate(r, 0, 1), r);
});

test('the same answer everywhere is noticed', () => {
  assert.equal(sameAnswers(fill(() => 4)), true);
  assert.equal(sameAnswers(fill((i) => (i % 5) + 1)), false);
});

test('each trait says how many of 100 people scored lower', () => {
  const middle = Object.fromEntries(traitScores(fill(() => 3)).map((s) => [s.trait, s.above]));
  assert.deepEqual(middle, { extraversion: 54, agreeableness: 15, conscientiousness: 33, stability: 54, openness: 8 });
  assert.ok(traitScores(fill((i) => (STATEMENTS[i].key === 1 ? 5 : 1))).every((s) => s.above === 99));
});
