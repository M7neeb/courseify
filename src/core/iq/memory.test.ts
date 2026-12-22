import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expectedReply, nextSequence, readTyped, recordSpan, spanIrt, spanLabel, startSpan, type SpanState } from './memory.ts';
import { makeRng } from './rng.ts';

const rev = (s: number[]) => [...s].reverse();

function run(kind: 'digitSpan' | 'spatialSpan', results: boolean[]): SpanState {
  let s = startSpan(kind);
  const rng = makeRng(9);
  for (const ok of results) {
    if (s.done) break;
    const shown = nextSequence(s, rng);
    s = recordSpan(s, shown, ok ? rev(shown) : shown.map((d) => (d + 1) % 10));
  }
  return s;
}

test('digit span starts at 3 digits, spatial span at 2 squares', () => {
  assert.equal(startSpan('digitSpan').length, 3);
  assert.equal(startSpan('spatialSpan').length, 2);
});

test('two misses at one length end the task', () => {
  const s = run('digitSpan', [true, true, false, false, true]);
  assert.equal(s.done, true);
  assert.equal(s.trials.length, 4);
  assert.equal(s.trials[3].length, 4);
});

test('one miss and one hit move up after the second trial', () => {
  const s = run('digitSpan', [false, true]);
  assert.equal(s.done, false);
  assert.equal(s.length, 4);
  assert.equal(s.trialAtLength, 0);
});

test('a perfect run gives 14 digit trials and 12 spatial trials', () => {
  const d = run('digitSpan', new Array(30).fill(true));
  assert.equal(d.done, true);
  assert.equal(d.trials.length, 14);
  assert.equal(d.trials[13].length, 9);
  const sp = run('spatialSpan', new Array(30).fill(true));
  assert.equal(sp.trials.length, 12);
  assert.equal(sp.trials[11].length, 7);
});

test('only the exact reverse counts as right', () => {
  const s = startSpan('digitSpan');
  assert.equal(recordSpan(s, [1, 2, 3], [3, 2, 1]).trials[0].correct, true);
  assert.equal(recordSpan(s, [1, 2, 3], [1, 2, 3]).trials[0].correct, false);
  assert.equal(recordSpan(s, [1, 2, 3], [3, 2]).trials[0].correct, false);
});

test('sequences have the right length and no immediate repeats', () => {
  const rng = makeRng(4);
  for (let i = 0; i < 200; i++) {
    const d = nextSequence({ ...startSpan('digitSpan'), length: 9 }, rng);
    assert.equal(d.length, 9);
    for (let k = 1; k < d.length; k++) assert.notEqual(d[k], d[k - 1]);
    for (const v of d) assert.ok(v >= 0 && v <= 9);
    const sp = nextSequence({ ...startSpan('spatialSpan'), length: 7 }, rng);
    assert.equal(new Set(sp).size, 7);
    for (const v of sp) assert.ok(v >= 0 && v <= 15);
  }
});

test('longer spans are harder and cannot be guessed', () => {
  for (const kind of ['digitSpan', 'spatialSpan'] as const) {
    let prev = -Infinity;
    for (let len = 2; len <= 9; len++) {
      const p = spanIrt(kind, len);
      assert.equal(p.c, 0);
      assert.ok(p.b > prev);
      prev = p.b;
    }
  }
  // An average adult gets about five digits back in reverse and six or seven forward.
  assert.equal(spanIrt('digitSpan', 5).b, -0.1);
  assert.equal(spanIrt('digitForward', 7).b, 0.5);
});

test('digits forward, and digits with letters sorted: the right reply counts, the shown order alone does not', () => {
  assert.deepEqual(expectedReply('digitForward', [4, 1, 7]), [4, 1, 7]);
  // 10 is A, 13 is D: digits first, then letters.
  assert.deepEqual(expectedReply('letterNumber', [13, 3, 10, 1]), [1, 3, 10, 13]);
  const rng = makeRng(3);
  let s = startSpan('letterNumber');
  for (let n = 0; n < 8 && !s.done; n++) {
    const shown = nextSequence(s, rng);
    assert.equal(new Set(shown).size, s.length);
    assert.ok(shown.some((v) => v < 10) && shown.some((v) => v >= 10));
    assert.equal(recordSpan(s, shown, shown).trials.at(-1)!.correct, false);
    s = recordSpan(s, shown, expectedReply('letterNumber', shown));
    assert.equal(s.trials.at(-1)!.correct, true);
  }
});

test('typed replies: spaces and small letters are fine', () => {
  assert.deepEqual(readTyped(' 1 3 a-d '), [1, 3, 10, 13]);
  assert.equal([1, 3, 10, 13].map(spanLabel).join(''), '13AD');
});
