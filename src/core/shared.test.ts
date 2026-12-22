import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { forgetNotes, MemoryStore } from './shared.ts';

test('the store in memory behaves like the real one', () => {
  const s = new MemoryStore();
  s.setItem('a', 1 as unknown as string);
  s.setItem('b', 'x');
  assert.deepEqual([s.length, s.getItem('a'), s.key(1), s.getItem('none'), s.key(9)], [2, '1', 'b', null, null]);
  s.removeItem('a');
  assert.equal(s.length, 1);
  s.clear();
  assert.equal(s.length, 0);
});

test('deleting everything leaves the notes of other pages on the same address alone', () => {
  const s = new MemoryStore();
  for (const key of ['course-app:syncRefresh', 'courseify:chessPrefs', 'courseify.seen.x', 'cf-focus', 'wrapped:year', 'cf-focus-other']) s.setItem(key, '1');
  forgetNotes(s);
  assert.deepEqual([s.key(0), s.key(1), s.length], ['wrapped:year', 'cf-focus-other', 2]);
});

test('every key the app writes to localStorage is one that gets deleted', () => {
  const root = new URL('../', import.meta.url);
  const keys = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|svelte)$/.test(f) && !f.endsWith('.test.ts'))
    .map((f) => readFileSync(new URL(f, root), 'utf8'))
    .filter((text) => text.includes('localStorage.setItem') || text.includes('writeJson(localStorage'))
    .flatMap((text) => [...text.matchAll(/const (?:[A-Z_]*KEY|DRAFT|PREFS)[A-Z_]* = '([^']+)'/g)].map((m) => m[1]));
  assert.ok(keys.length >= 12, `found only ${keys.length}`);
  const s = new MemoryStore();
  for (const key of keys) s.setItem(key, '1');
  forgetNotes(s);
  assert.equal(s.length, 0, s.key(0) ?? '');
});
