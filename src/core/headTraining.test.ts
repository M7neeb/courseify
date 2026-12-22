import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seededRng } from './drills.ts';
import { NBACK_TARGETS, NBACK_TRIES, nbackPlaces, nbackResult, sprintSum } from './headTraining.ts';

const matches = (places: number[], n: number) => places.flatMap((p, i) => (i >= n && places[i - n] === p ? [i] : []));

test('an n-back round always has the same number of matches, none in the lead-in', () => {
  for (const n of [1, 2, 3]) {
    for (let seed = 0; seed < 300; seed++) {
      const places = nbackPlaces(seededRng(seed), n);
      assert.equal(places.length, NBACK_TRIES + n);
      assert.ok(places.every((p) => Number.isInteger(p) && p >= 0 && p < 9));
      assert.equal(matches(places, n).length, NBACK_TARGETS);
    }
  }
});

test('wrong taps cost as much as found matches bring, so tapping always gives nothing', () => {
  const places = nbackPlaces(seededRng(4), 2);
  const right = matches(places, 2);
  const all = places.map((_, i) => i);
  assert.deepEqual(nbackResult(places, 2, new Set(right)), { targets: NBACK_TARGETS, found: NBACK_TARGETS, wrong: 0, percent: 100 });
  assert.equal(nbackResult(places, 2, new Set()).percent, 0);
  assert.equal(nbackResult(places, 2, new Set(all)).percent, 0);
  const one = nbackResult(places, 2, new Set([...right.slice(1), all.find((i) => i > 2 && !right.includes(i))!]));
  assert.deepEqual([one.found, one.wrong], [NBACK_TARGETS - 1, 1]);
});

test('sums are right, whole and never negative', () => {
  for (const level of [1, 2, 3] as const) {
    const seen = new Set<string>();
    for (let seed = 0; seed < 500; seed++) {
      const s = sprintSum(seededRng(seed), level);
      const js = s.text.replace(/−/g, '-').replace(/×/g, '*').replace(/:/g, '/').replace(/²/g, '**2').replace(/(\d+) % of (\d+)/, '$1/100*$2');
      assert.ok(Math.abs(Function(`return ${js}`)() - s.answer) < 1e-9, s.text);
      assert.ok(Number.isInteger(s.answer) && s.answer >= 0, s.text);
      seen.add(s.text);
    }
    assert.ok(seen.size > 150, `level ${level}: ${seen.size}`);
  }
});
