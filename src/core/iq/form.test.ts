import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBank } from './bank.ts';
import { FORM_COUNTS, pickForm, type FormPart } from './form.ts';
import { makeRng } from './rng.ts';

const bank = loadBank();
const byId = new Map(bank.map((i) => [i.id, i]));
const PARTS: FormPart[] = ['reasoning', 'numbers', 'spatial', 'words'];

test('a form has the right number of each puzzle type', () => {
  const form = pickForm(bank, 'en', new Set(), makeRng(1));
  for (const part of PARTS) {
    for (const [type, n] of Object.entries(FORM_COUNTS[part])) {
      assert.equal(form.parts[part].items.filter((id) => byId.get(id)!.type === type).length, n, `${part} ${type}`);
    }
  }
  assert.equal(form.parts.reasoning.items.length, 11);
  assert.equal(form.parts.numbers.items.length, 11);
  assert.equal(form.parts.spatial.items.length, 11);
  assert.equal(form.parts.words.items.length, 11);
});

test('puzzles run from easy to hard and cover the range', () => {
  const form = pickForm(bank, 'en', new Set(), makeRng(2));
  for (const part of PARTS) {
    const bs = form.parts[part].items.map((id) => byId.get(id)!.irt.b);
    assert.deepEqual(bs, [...bs].sort((a, b) => a - b), part);
    assert.ok(bs[0] < -1 && bs[bs.length - 1] > 1, `${part}: ${bs.join(',')}`);
  }
});

test('a second attempt mostly gets new puzzles', () => {
  const first = pickForm(bank, 'en', new Set(), makeRng(3));
  const seen = new Set(PARTS.flatMap((p) => first.parts[p].items));
  const second = pickForm(bank, 'en', seen, makeRng(4));
  for (const part of PARTS) {
    const overlap = second.parts[part].items.filter((id) => seen.has(id)).length;
    assert.ok(overlap <= 2, `${part} repeats ${overlap}`);
  }
});

test('when every puzzle has been seen a full form still comes back', () => {
  const form = pickForm(bank, 'de', new Set(bank.map((i) => i.id)), makeRng(5));
  for (const part of PARTS) assert.equal(form.parts[part].items.length, 11);
});

test('word puzzles come in the attempt language and practice stays apart', () => {
  const form = pickForm(bank, 'de', new Set(), makeRng(6));
  for (const id of form.parts.words.items) assert.equal(byId.get(id)!.lang, 'de');
  assert.equal(byId.get(form.parts.words.practice)!.lang, 'de');
  for (const part of PARTS) {
    assert.ok(byId.get(form.parts[part].practice)!.practice);
    for (const id of form.parts[part].items) assert.ok(!byId.get(id)!.practice);
  }
});
