import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, answerSpan, currentItemId, currentSpanKind, isMain, longestSpans, mainAttempt, resume, showItem, startAttempt, testOf, testResult, together, typeCounts, unfinishedAttempt, type IqAttempt } from './attempt.ts';
import { loadBank } from './bank.ts';
import { decodeKey } from './key.ts';
import { expectedReply, nextSequence } from './memory.ts';
import { PLANS, TEST_LIST, type TestId } from './plans.ts';
import { makeRng } from './rng.ts';

const bank = loadBank();
const byId = new Map(bank.map((i) => [i.id, i]));

/** Takes a whole test; `right` decides each answer. */
function take(id: TestId, right: (n: number) => boolean, seed = 1, start = Date.UTC(2026, 11, 21)): IqAttempt {
  let t = start;
  const rng = makeRng(seed);
  let a = startAttempt(bank, 'en', '25-39', new Set(), rng, new Date(t), id);
  for (let n = 0; !a.finishedAt; n++) {
    assert.ok(n < 300, `${id} never ends`);
    const kind = currentSpanKind(a);
    if (kind) {
      const shown = nextSequence(a.spans[kind]!, rng);
      a = answerSpan(a, bank, shown, right(n) ? expectedReply(kind, shown) : [], (t += 5000));
      continue;
    }
    const item = byId.get(currentItemId(a)!)!;
    a = showItem(a, item.id, (t += 1000));
    const key = decodeKey(item.id, item.key);
    a = answer(a, bank, right(n) ? key : (key + 1) % item.options.length, (t += 9000));
  }
  return a;
}

test('every test runs to its end and scores between floor and ceiling in the right order', () => {
  for (const id of TEST_LIST) {
    const none = testResult(take(id, () => false), bank).overall!;
    const half = testResult(take(id, (n) => n % 2 === 0), bank).overall!;
    const all = testResult(take(id, () => true), bank).overall!;
    assert.ok(none.iq < half.iq && half.iq < all.iq, `${id}: ${none.iq} ${half.iq} ${all.iq}`);
  }
});

test('a form holds exactly the puzzles its plan names', () => {
  for (const id of TEST_LIST) {
    const a = take(id, () => true);
    const counts = Object.fromEntries(typeCounts(a, bank).map((r) => [r.type, r.total]));
    assert.deepEqual(counts, Object.assign({}, ...Object.values(PLANS[id].counts)), id);
    assert.deepEqual(a.partOrder, PLANS[id].order);
  }
});

test('the memory test runs four tasks and reports the longest row in each', () => {
  const a = take('memory', (n) => n < 6);
  assert.deepEqual(longestSpans(a).map((x) => x.kind), ['digitForward', 'digitSpan', 'spatialSpan', 'letterNumber']);
  assert.deepEqual(longestSpans(a).map((x) => x.longest), [6, 0, 0, 0]);
});

test('each test has its own main result and its own open attempt', () => {
  const iq = take('iq', () => true, 1, Date.UTC(2026, 11, 20));
  const figures = take('figures', () => true, 2);
  const later = take('figures', () => true, 3, Date.UTC(2026, 11, 22));
  const open = startAttempt(bank, 'en', '25-39', new Set(), makeRng(4), new Date(), 'spatial');
  const all = [later, iq, figures, open];
  assert.equal(testOf(iq), 'iq');
  assert.equal('test' in iq, false);
  assert.equal(mainAttempt(all)!.id, iq.id);
  assert.equal(mainAttempt(all, 'figures')!.id, figures.id);
  assert.equal(isMain(later, all), false);
  assert.equal(mainAttempt(all, 'spatial'), undefined);
  assert.equal(unfinishedAttempt(all), undefined);
  assert.equal(unfinishedAttempt(all, 'spatial')!.id, open.id);
});

test('a single-part test left on its last puzzle ends when it is opened again', () => {
  let a = startAttempt(bank, 'en', '25-39', new Set(), makeRng(4), new Date(), 'spatial');
  while (a.current!.index < 17) a = answer(a, bank, null, 0);
  a = resume(showItem(a, currentItemId(a)!, 0), bank);
  assert.ok(a.finishedAt);
});

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1);
const everyThird = (n: number) => n % 3 !== 0;

test('tests taken together give one sharper score', () => {
  const first = take('iq', everyThird, 1, T0);
  const second = take('iq', everyThird, 2, T0 + DAY);
  assert.equal(together([first], bank), null);
  const both = together([second, first], bank)!;
  assert.equal(both.tests, 2);
  const width = (d: { low: number; high: number }) => d.high - d.low;
  assert.ok(width(both.result.overall) < width(testResult(first, bank).overall!) * 0.9);
  assert.deepEqual(Object.keys(both.result.parts), PLANS.iq.order);
});

test('a smaller test only counts once there is a full one, and unreliable or under-16 tests never do', () => {
  const iq = take('iq', everyThird, 1, T0);
  const figures = take('figures', everyThird, 2, T0 + DAY);
  assert.equal(together([figures, take('memory', everyThird, 3, T0)], bank), null);
  assert.equal(together([iq, figures], bank)!.tests, 2);
  assert.equal(together([iq, { ...figures, flags: { tabSwitches: 5, fastCorrect: 0 } }], bank), null);
  assert.equal(together([iq, { ...figures, age: 'under16' }], bank), null);
});

test('a puzzle seen twice counts once, and gains from practice are taken off', () => {
  const iq = take('iq', everyThird, 1, T0);
  const again = { ...iq, id: 'again', finishedAt: new Date(T0 + DAY).toISOString(), spans: {} };
  const same = together([iq, again], bank)!.result.overall;
  assert.deepEqual({ low: same.low, high: same.high }, { low: testResult(iq, bank).overall!.low, high: testResult(iq, bank).overall!.high });
  // The same rows given back in a second test are worth a little less than in the first.
  const twice = together([iq, { ...iq, id: 'again', finishedAt: again.finishedAt }], bank)!.result.parts.memory!;
  assert.ok(twice.iq <= testResult(iq, bank).parts.memory!.iq + 1);
});
