import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bioProblem, isBlocked, nameProblem, tidyName } from './names.ts';

test('ordinary names pass, including ones that contain a blocked word by chance', () => {
  for (const n of ['Muneeb', 'Nigel', 'Yamashita', 'Matsushita', 'Minute Man', 'Con', 'Scott_99', 'Jürgen', 'Анна', 'Dickens', 'Cockburn', 'Sussex', 'Hitchcock fan', 'Skyscraper']) {
    assert.equal(nameProblem(n), null, n);
  }
});

test('slurs and obscenities are refused, also with spelling tricks', () => {
  for (const n of ['fuck', 'FuUuck you', 'f.u.c.k', 'n1gg3r', 'big nigga', 'Hurensohn', 'sh1t', 'r3tard', 'Nazi Joe', 'k y s']) {
    assert.equal(isBlocked(n), true, n);
  }
});

test('name rules: length and characters', () => {
  assert.equal(nameProblem('ab'), 'short');
  assert.equal(nameProblem('  ab  '), 'short');
  assert.equal(nameProblem('a'.repeat(21)), 'long');
  assert.equal(nameProblem('Max <b>'), 'chars');
  assert.equal(nameProblem('_max'), 'chars');
  assert.equal(nameProblem('Max Power'), null);
  assert.equal(tidyName('  Max   Power '), 'Max Power');
});

test('bios: length and the same filter', () => {
  assert.equal(bioProblem(''), null);
  assert.equal(bioProblem('I like the Sicilian.'), null);
  assert.equal(bioProblem('x'.repeat(161)), 'long');
  assert.equal(bioProblem('you are a bitch'), 'blocked');
});
