import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { optionOrder } from './optionOrder.ts';

const dir = new URL('../../courses/', import.meta.url);

test('in no ready-made course the right answer has a favourite place', () => {
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const places = [0, 0, 0, 0, 0, 0];
    let n = 0;
    (function walk(x: unknown): void {
      if (Array.isArray(x)) return x.forEach(walk);
      if (typeof x !== 'object' || x === null) return;
      const q = x as { kind?: string; id?: string; options?: string[]; answer?: number };
      if (q.kind === 'multiple-choice' && q.options!.length >= 3) {
        places[optionOrder(q.options!, `${q.id}:0`).indexOf(q.answer!)]! += 1;
        n++;
      }
      Object.values(x).forEach(walk);
    })(JSON.parse(readFileSync(new URL(file, dir), 'utf8')));
    if (n >= 20) assert.ok(Math.max(...places) / n < 0.5, `${file}: ${places}`);
  }
});

test('no formula in running text loses its times signs to Markdown', () => {
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const text = readFileSync(new URL(file, dir), 'utf8');
    for (const [, value] of text.matchAll(/"(?:prompt|markdown|normal|simple|explanation|hint)": "((?:[^"\\\\]|\\\\.)*)"/g)) {
      const plain = value!.replace(/```.*?```|`[^`]*`|\$\$.*?\$\$|\$[^$]+\$/g, '');
      assert.doesNotMatch(plain, /[\d)]\*[A-Z_].*[\w)]\*[\w(]/, file);
    }
  }
});

test('the order is the same each time for the same key, and another one next time', () => {
  const list = ['a1', 'b1', 'c1', 'd1'];
  assert.deepEqual(optionOrder(list, 'q:0'), optionOrder(list, 'q:0'));
  assert.deepEqual([...optionOrder(list, 'q:0')].sort(), [0, 1, 2, 3]);
  assert.ok(new Set(Array.from({ length: 12 }, (_, i) => optionOrder(list, `q:${i}`).join())).size > 5);
});

test('numbers stand by size, and what speaks of the others stands below them', () => {
  assert.deepEqual(optionOrder(['200', '50', '100'], 'x'), [1, 2, 0]);
  assert.deepEqual(optionOrder(['1,5', '0,2', '-3'], 'x'), [2, 1, 0]);
  for (let i = 0; i < 20; i++) {
    assert.equal(optionOrder(['1:1', 'keine', '1:n', 'n:m'], `k${i}`)[3], 1);
    assert.equal(optionOrder(['Beide gleich', 'Der eine', 'Der andere'], `k${i}`)[2], 0);
    assert.equal(optionOrder(['none of them', 'This one', 'That one'], `k${i}`)[2], 0);
  }
  // "All tests are dropped" is an answer like any other.
  assert.ok(Array.from({ length: 20 }, (_, i) => optionOrder(['Alle Tests entfallen', 'b', 'c'], `k${i}`)[2]).some((x) => x !== 0));
  assert.deepEqual(optionOrder([], 'x'), []);
});
