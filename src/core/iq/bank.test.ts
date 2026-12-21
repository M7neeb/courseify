import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBank, validateBank } from './bank.ts';
import { decodeKey } from './key.ts';
import { solveItem } from './solve.ts';
import type { BankItem, IqPart } from './types.ts';

const bank = loadBank();
const PICTURE_PARTS: IqPart[] = ['reasoning', 'numbers', 'spatial'];
const groups: [string, BankItem[]][] = [
  ...PICTURE_PARTS.map((p) => [p, bank.filter((i) => i.part === p)] as [string, BankItem[]]),
  ['words en', bank.filter((i) => i.part === 'words' && i.lang === 'en')],
  ['words de', bank.filter((i) => i.part === 'words' && i.lang === 'de')]
];

test('each part has enough scored puzzles and exactly one practice puzzle', () => {
  for (const [name, items] of groups) {
    assert.ok(items.filter((i) => !i.practice).length >= 33, name);
    assert.equal(items.filter((i) => i.practice).length, 1, name);
  }
});

test('every generated puzzle still solves to its stored answer', () => {
  for (const item of bank.filter((i) => i.part !== 'words')) {
    assert.deepEqual(solveItem(item), [decodeKey(item.id, item.key)], item.id);
  }
});

test('ids are unique and IRT values follow the phase 1 rules', () => {
  assert.equal(new Set(bank.map((i) => i.id)).size, bank.length);
  for (const item of bank) {
    assert.equal(item.irt.a, 1.3);
    assert.equal(item.irt.c, 1 / item.options.length);
  }
});

test('practice puzzles never share a rule combination with a scored puzzle', () => {
  const scoredTemplates = new Set(bank.filter((i) => !i.practice).map((i) => i.template));
  for (const p of bank.filter((i) => i.practice)) assert.ok(!scoredTemplates.has(p.template), p.id);
});

test('each part covers easy and hard puzzles', () => {
  for (const [name, items] of groups) {
    const bs = items.filter((i) => !i.practice).map((i) => i.irt.b);
    assert.ok(bs.filter((b) => b < -1).length >= 5, `${name} easy`);
    assert.ok(bs.filter((b) => b > 1).length >= 5, `${name} hard`);
  }
});

test('the bank passes its own checks', () => {
  assert.deepEqual(validateBank(bank, { requireReviewed: false }), []);
});

test('validation refuses unreviewed word puzzles when asked to', () => {
  const words = bank.filter((i) => i.part === 'words' && !i.reviewed);
  if (words.length) assert.ok(validateBank(bank, { requireReviewed: true }).length > 0);
});
