import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEFORE_NEWS, compareVersions, newerVersion, readVersionText, VERSION } from './version.ts';

test('package.json and its lock file carry the same version as the app', () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
  const read = (f: string) => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'));
  assert.equal(read('package.json').version, VERSION);
  assert.equal(read('package-lock.json').version, VERSION);
});

test('versions are compared by their numbers, not letter by letter', () => {
  assert.ok(compareVersions('1.100.0', '1.99.0') > 0);
  assert.ok(compareVersions('1.9.1', '1.10.0') < 0);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  assert.ok(compareVersions('1.0.0', 'nonsense') > 0);
  assert.equal(newerVersion('1.99.0', '1.100.0'), '1.100.0');
  assert.ok(compareVersions(VERSION, BEFORE_NEWS) > 0);
});

test('only a real version is read from a file', () => {
  assert.equal(readVersionText('1.109.0'), '1.109.0');
  for (const raw of [undefined, 3, '1.109', 'x1.1.1', {}]) assert.equal(readVersionText(raw), '');
});
