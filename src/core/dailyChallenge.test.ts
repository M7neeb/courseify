import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DAILY_KEEP,
  DAILY_SIZE,
  challengeShare,
  dailyQuestions,
  dailySeed,
  dayMarks,
  dayStreak,
  fiveShare,
  markFor,
  mergeDaily,
  readDaily,
  recordDay,
  score,
  shiftDay
} from './dailyChallenge.ts';
import type { Course } from './types.ts';

const et = JSON.parse(readFileSync(new URL('../../courses/elektrotechnik-grundlagen.json', import.meta.url), 'utf8')) as Course;

test('the same course and day give the same questions; another day gives others', () => {
  const a = dailyQuestions(et, '2026-12-15').map((q) => q.id);
  const b = dailyQuestions(structuredClone(et), '2026-12-15').map((q) => q.id);
  assert.equal(a.length, DAILY_SIZE);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, a.length, 'no question twice');
  assert.notDeepEqual(dailyQuestions(et, '2026-12-16').map((q) => q.id), a);
  assert.notEqual(dailySeed('a', '2026-12-15'), dailySeed('b', '2026-12-15'));
});

test('the first answer to each question decides its mark', () => {
  assert.equal(markFor(true, false), 'r');
  assert.equal(markFor(true, true), 'h');
  assert.equal(markFor(false, false), 'w');
  const first = new Map([['q1', 'r'], ['q2', 'w'], ['q3', 'h']] as const);
  assert.equal(dayMarks(['q1', 'q2', 'q3', 'q4'], first, new Set(['q4'])), 'rwhr');
  assert.equal(score('rwhr'), 2);
});

test('the first result of a day stands, and old days drop off', () => {
  let d = recordDay(undefined, '2026-12-15', 'et', 'rrwh');
  d = recordDay(d, '2026-12-15', 'et', 'rrrr');
  assert.equal(d['2026-12-15']!.et, 'rrwh');
  d = recordDay(d, '2026-12-15', 'sql', 'rr');
  assert.deepEqual(Object.keys(d['2026-12-15']!), ['et', 'sql']);
  let day = '2026-01-01';
  for (let i = 0; i < DAILY_KEEP + 10; i++) {
    d = recordDay(d, day, 'et', 'r');
    day = shiftDay(day, 1);
  }
  assert.equal(Object.keys(d).length, DAILY_KEEP);
  assert.ok(d['2026-12-15']);
});

test('the streak counts days in a row ending today or yesterday', () => {
  const d = { '2026-12-13': { et: 'r' }, '2026-12-14': { et: 'r' }, '2026-12-15': { sql: 'w' } };
  assert.equal(dayStreak(d, '2026-12-15'), 3);
  assert.equal(dayStreak(d, '2026-12-16'), 3, 'today not played yet keeps the streak');
  assert.equal(dayStreak(d, '2026-12-17'), 0);
  assert.equal(dayStreak(undefined, '2026-12-15'), 0);
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
});

test('two devices merge without losing a day, and the first device keeps its result', () => {
  const phone = { '2026-12-14': { et: 'rr' }, '2026-12-15': { et: 'rw' } };
  const pc = { '2026-12-15': { et: 'rr', sql: 'h' } };
  assert.deepEqual(mergeDaily(phone, pc), { '2026-12-14': { et: 'rr' }, '2026-12-15': { et: 'rw', sql: 'h' } });
  assert.deepEqual(mergeDaily(undefined, pc), pc);
});

test('reading a backup keeps good days and drops junk', () => {
  assert.deepEqual(readDaily({ '2026-12-15': { et: 'rhw', bad: 'xyz', n: 3 }, nope: { et: 'r' } }), { '2026-12-15': { et: 'rhw' } });
  assert.equal(readDaily('x'), undefined);
  assert.equal(readDaily({}), undefined);
});

test('share texts show the squares and the score, never the answers', () => {
  const text = challengeShare('Elektrotechnik', '2026-12-15', 'rrhwrr', 'en');
  assert.equal(text, 'Courseify · Elektrotechnik · 15 Dec 2026\n🟩🟩🟨🟥🟩🟩 4/6');
  assert.match(challengeShare('ET', '2026-12-15', 'r', 'de'), /15\. Dez\. 2026/);
  const five = fiveShare('Five letters', '2026-12-15', [['none', 'place', 'none', 'none', 'right'], ['right', 'right', 'right', 'right', 'right']], true, 6, 'en');
  assert.equal(five, 'Courseify · Five letters · 15 Dec 2026 · 2/6\n⬛🟨⬛⬛🟩\n🟩🟩🟩🟩🟩');
  assert.match(fiveShare('F', '2026-12-15', [], false, 6, 'en'), /X\/6/);
});

test('a one-line result gets a square only when it was solved or missed', async () => {
  const { lineShare } = await import('./dailyChallenge.ts');
  assert.equal(lineShare('Daily Sudoku', '2026-12-15', '4:05', 'en', true), 'Courseify · Daily Sudoku · 15 Dec 2026\n🟩 4:05');
  assert.equal(lineShare('Daily puzzle', '2026-12-15', 'Missed', 'en', false), 'Courseify · Daily puzzle · 15 Dec 2026\n🟥 Missed');
  assert.equal(lineShare('X', '2026-12-15', 'line', 'en'), 'Courseify · X · 15 Dec 2026\nline');
});
