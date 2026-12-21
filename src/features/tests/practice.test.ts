import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBank } from '../../core/iq/bank.ts';
import { decodeKey } from '../../core/iq/key.ts';

// The practice explanations (tests.explain.* in the i18n files) describe these exact puzzles. If the
// bank is rebuilt and a practice puzzle changes, this fails so the wording gets updated too.

const bank = loadBank();
const item = (id: string) => bank.find((i) => i.id === id)!;
const answerOf = (id: string) => item(id).options[decodeKey(id, item(id).key)];

test('the practice grid runs empty, grey, black along each row with squares', () => {
  const cells = (item('grid-p').spec as { cells: ({ shapes: { kind: string; fill: string }[] } | null)[] }).cells;
  for (let row = 0; row < 3; row++) {
    const fills = cells.slice(row * 3, row * 3 + 3).map((c) => c?.shapes[0].fill ?? null);
    assert.deepEqual(fills, row < 2 ? ['none', 'muted', 'ink'] : ['none', 'muted', null]);
  }
  assert.deepEqual(answerOf('grid-p'), { shapes: [{ kind: 'square', fill: 'ink', size: 2, pos: 0, rot: 0 }] });
});

test('the practice series adds 3 and ends at 19', () => {
  assert.deepEqual((item('ser-p').spec as { terms: number[] }).terms, [4, 7, 10, 13, 16, 19]);
  assert.equal(answerOf('ser-p'), 22);
});

test('the practice words are night/day and foot/hand', () => {
  assert.equal((item('en-p01').spec as { prompt: string }).prompt, 'night : dark = day : ?');
  assert.equal(answerOf('en-p01'), 'light');
  assert.equal((item('de-p01').spec as { prompt: string }).prompt, 'Fuß : Schuh = Hand : ?');
  assert.equal(answerOf('de-p01'), 'Handschuh');
});

test('the practice rotation keeps a mirror image among its wrong options', () => {
  assert.equal(item('rot-p').type, 'rotation');
  assert.ok(item('rot-p').template.includes('flat'));
});
