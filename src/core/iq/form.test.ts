import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, currentItemId, partLength, startAttempt, testResult, type IqAttempt } from './attempt.ts';
import { loadBank } from './bank.ts';
import { emptyForm, type FormPart } from './form.ts';
import { decodeKey } from './key.ts';
import { PLANS, type TestId } from './plans.ts';
import { makeRng } from './rng.ts';

const bank = loadBank();
const byId = new Map(bank.map((i) => [i.id, i]));

/** Takes a test without a memory part; `right` decides each answer. */
function take(right: (b: number) => boolean, opts: { seed?: number; seen?: Set<string>; test?: TestId } = {}): IqAttempt {
  const { seed = 1, seen = new Set(), test = 'figures' } = opts;
  let a = startAttempt(bank, 'en', '25-39', seen, makeRng(seed), new Date(0), test);
  while (a.current) {
    const item = byId.get(currentItemId(a)!)!;
    const key = decodeKey(item.id, item.key);
    a = answer(a, bank, right(item.irt.b) ? key : (key + 1) % item.options.length, 0, false, seen);
  }
  return a;
}
const shown = (a: IqAttempt) => a.responses.map((r) => r.itemId);
const levels = (a: IqAttempt) => shown(a).map((id) => byId.get(id)!.irt.b);
const mean = (list: number[]) => list.reduce((x, y) => x + y, 0) / list.length;

test('kinds take turns, starting with the one that was practised', () => {
  const form = emptyForm(bank, 'en', PLANS.iq.counts);
  assert.deepEqual(form.parts.reasoning.kinds!.slice(0, 5), ['grid', 'steps', 'overlay', 'grid', 'steps']);
  for (const [part, p] of Object.entries(form.parts)) {
    assert.equal(p.kinds!.length, 15, part);
    if (part !== 'words') assert.equal(byId.get(p.practice)!.type, p.kinds![0], part);
  }
});

test('right answers bring harder puzzles, wrong ones easier', () => {
  const strong = levels(take(() => true));
  const weak = levels(take(() => false));
  assert.ok(strong[0] < 0 && weak[0] < 0, 'both start gently');
  assert.ok(mean(strong.slice(-6)) > 1.4, strong.join(' '));
  assert.ok(mean(weak.slice(-6)) < -0.8, weak.join(' '));
});

test('no puzzle comes twice in a test, and only the places so far are picked', () => {
  for (let seed = 1; seed < 6; seed++) {
    const ids = shown(take((b) => b < 0.5, { seed, test: 'short' }));
    assert.equal(new Set(ids).size, ids.length);
  }
  const a = startAttempt(bank, 'en', '25-39', new Set(), makeRng(1), new Date(0));
  assert.equal(a.form.parts.reasoning.items.length, 1);
  assert.equal(a.form.parts.numbers.items.length, 0);
  assert.equal(partLength(a, 'reasoning'), 15);
});

test('a retake mostly brings new puzzles', () => {
  const first = take((b) => b < 0.5);
  const seen = new Set(shown(first));
  const again = shown(take((b) => b < 0.5, { seed: 2, seen }));
  const repeats = again.filter((id) => seen.has(id)).length;
  assert.ok(repeats <= 3, `${repeats} repeats`);
});

test('a test still ends when every puzzle has been shown before', () => {
  assert.equal(take(() => true, { seen: new Set(bank.map((i) => i.id)) }).responses.length, 18);
});

test('the same answers lead to the same puzzles after a reload', () => {
  const start = () => startAttempt(bank, 'en', '25-39', new Set(), makeRng(9), new Date(0), 'spatial');
  let a = start();
  let b = start();
  for (let i = 0; i < 10; i++) {
    a = answer(a, bank, 0, 0);
    b = answer(JSON.parse(JSON.stringify(b)), bank, 0, 0);
  }
  assert.deepEqual(a.form, b.form);
});

test('a test from before puzzles adjusted can be finished and scored', () => {
  const fresh = startAttempt(bank, 'en', '25-39', new Set(), makeRng(1), new Date(0), 'spatial');
  const items = bank.filter((i) => i.part === 'spatial' && !i.practice).slice(0, 6).map((i) => i.id);
  let a: IqAttempt = { ...fresh, form: { parts: { spatial: { practice: 'rot-p', items } } as unknown as Record<FormPart, { practice: string; items: string[] }> } };
  assert.equal(partLength(a, 'spatial'), 6);
  for (let i = 0; i < 6; i++) a = answer(a, bank, 0, 0);
  assert.ok(a.finishedAt);
  assert.deepEqual(shown(a), items);
  assert.ok(testResult(a, bank).overall);
});
