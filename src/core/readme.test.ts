import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { CATALOG_INFO } from './catalogEntries.ts';
import { BOTS } from './bots.ts';

const readme = readFileSync('README.md', 'utf8');

test('the README lists every course that comes with the app, with its lessons', () => {
  for (const { title, lessons } of CATALOG_INFO) {
    const row = readme.split('\n').find((line) => line.startsWith(`| ${title} |`));
    assert.ok(row, `${title} is missing`);
    assert.ok(row.endsWith(`| ${lessons} |`), `${title} has ${lessons} lessons`);
  }
});

test('the README names files that exist and uses every screenshot', () => {
  for (const [, path] of readme.matchAll(/(?:src="|\]\()(?!https?:|#)([^")]+)/g)) assert.ok(existsSync(path!), path);
  for (const name of readdirSync('docs/screenshots')) assert.ok(readme.includes(`docs/screenshots/${name}`), `${name} is not used`);
});

test('the README has the right number of chess bots', () => {
  assert.ok(readme.includes(`${BOTS.length} bots`), String(BOTS.length));
});
