import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBank, validateBank } from './bank.ts';
import { decodeKey } from './key.ts';
import { solveItem } from './solve.ts';
import { visibleShares, type Block } from './gen/rotation.ts';
import { PLANS } from './plans.ts';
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

test('every cube in a 3D rotation picture can be seen', () => {
  for (const item of bank.filter((i) => i.type === 'rotation')) {
    const spec = item.spec as { target: Block[] };
    const shapes = [spec.target, ...(item.options as { blocks: Block[] }[]).map((o) => o.blocks)];
    if (spec.target.every((b) => b[2] === 0)) continue;
    for (const blocks of shapes) {
      assert.ok(Math.min(...visibleShares(blocks)) >= 0.15, `${item.id} ${JSON.stringify(blocks)}`);
    }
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
  assert.deepEqual(validateBank(bank, { requireReviewed: true }), []);
});

test('validation refuses unreviewed word puzzles when asked to', () => {
  const unreviewed = bank.map((i) => (i.id === 'en-a01' ? { ...i, reviewed: undefined } : i));
  assert.deepEqual(validateBank(unreviewed, { requireReviewed: true }), ['en-a01: not reviewed yet']);
});

test('every kind of puzzle in a test has enough for three tests, hard ones included', () => {
  for (const [id, plan] of Object.entries(PLANS)) {
    for (const counts of Object.values(plan.counts)) {
      for (const [type, n] of Object.entries(counts)) {
        const pool = bank.filter((i) => i.type === type && !i.practice && (i.lang ?? 'en') === 'en');
        assert.ok(pool.length >= n * 3, `${id} ${type}: ${pool.length}`);
        if (id === 'iq') assert.ok(pool.filter((i) => i.irt.b >= 1.5).length >= 5, `${type} hard`);
      }
    }
  }
});
