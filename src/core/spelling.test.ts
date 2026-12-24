import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitCommas } from './commas.ts';
import { afterSpelling, BACK_AFTER, capitalize, nextSpelling, SPELLING_DRILLS, spellingTasks, withoutCapitals, type Round } from './spelling.ts';

const LEVELS = [1, 2, 3] as const;

test('every level has enough tasks, each only once and with its rule', () => {
  const seen = new Set<string>();
  for (const drill of SPELLING_DRILLS) for (const level of LEVELS) {
    const tasks = spellingTasks(drill, level);
    assert.ok(tasks.length >= 12, `${drill} ${level}`);
    for (const task of tasks) {
      assert.ok(!seen.has(drill + task.text), task.text);
      seen.add(drill + task.text);
      assert.match(task.why, /^[„A-ZÄÖÜ].*[.!?]$/, task.why);
      assert.match(task.text, /[.!?]$/, task.text);
      assert.equal(!!task.words, drill === 'wordpairs');
    }
  }
});

test('a second way to set the commas is the same sentence', () => {
  for (const level of LEVELS) for (const { text, also } of spellingTasks('commas', level)) if (also) assert.equal(splitCommas(also).words.join(' '), splitCommas(text).words.join(' '));
  // Some sentences need no comma, or nobody would have to think.
  for (const level of LEVELS) assert.ok(spellingTasks('commas', level).some((x) => !x.text.includes(',')));
});

test('words to choose from fit one gap and differ', () => {
  for (const level of LEVELS) for (const { text, words } of spellingTasks('wordpairs', level)) {
    assert.equal(text.split('___').length, 2, text);
    assert.equal(new Set(words).size, 2, text);
  }
});

test('capital letters are taken away and put back', () => {
  assert.deepEqual(withoutCapitals('Beim Lernen hört sie gern Musik.'), { words: ['Beim', 'lernen', 'hört', 'sie', 'gern', 'musik.'], capital: [1, 5] });
  assert.deepEqual(withoutCapitals('Nach langem Überlegen sagte er zu.').capital, [2]);
  for (const level of LEVELS) for (const { text } of spellingTasks('capitals', level)) {
    const { words, capital } = withoutCapitals(text);
    assert.equal(words.map((w, i) => (capital.includes(i) ? capitalize(w) : w)).join(' '), text);
  }
});

test('a mistake comes back after a few tasks, and nothing is asked twice before all were asked', () => {
  const tasks = spellingTasks('commas', 1);
  let round: Round = { asked: [], missed: {} };
  const first = nextSpelling(tasks, round, () => 0.5);
  round = afterSpelling(round, first.id, false);
  for (let i = 0; i < BACK_AFTER; i++) {
    const task = nextSpelling(tasks, round, () => 0);
    assert.notEqual(task.id, first.id);
    round = afterSpelling(round, task.id, true);
  }
  assert.equal(nextSpelling(tasks, round).id, first.id);
  round = afterSpelling(round, first.id, true);
  assert.deepEqual(round.missed, {});
  while (new Set(round.asked).size < tasks.length) {
    const task = nextSpelling(tasks, round);
    assert.ok(!round.asked.includes(task.id));
    round = afterSpelling(round, task.id, true);
  }
  // From here on the one asked longest ago, never the same twice in a row.
  for (let i = 0; i < 40; i++) {
    const task = nextSpelling(tasks, round);
    assert.notEqual(task.id, round.asked.at(-1));
    round = afterSpelling(round, task.id, i % 4 > 0);
  }
});
