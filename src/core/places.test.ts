import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findPlaces, PLACES } from './places.ts';
import { formatHash, parseHash } from './router.ts';

const dict = (lang: string) => JSON.parse(readFileSync(new URL(`../i18n/${lang}.json`, import.meta.url), 'utf8')) as Record<string, string>;
const en = dict('en');
const de = dict('de');
const find = (q: string, texts = en) => findPlaces(q, (k) => texts[k] ?? k, texts === de ? 'de' : 'en').map((p) => p.href);

test('every place has a name in both languages and leads to its own page', () => {
  assert.equal(new Set(PLACES.map((p) => p.href)).size, PLACES.length);
  for (const p of PLACES) {
    for (const key of [p.key, ...(p.area ? [p.area] : [])]) assert.ok(en[key] && de[key], key);
    assert.equal(formatHash(parseHash(p.href)), p.href);
  }
});

test('names are found first, other words after them', () => {
  assert.equal(find('chess')[0], '#/play');
  assert.equal(find('Schach', de)[0], '#/play');
  assert.equal(find('resistor')[0], '#/drills/resistor');
  assert.ok(find('widerstand', de).includes('#/drills/resistor'));
  assert.deepEqual(find('dark'), ['#/settings']);
  assert.equal(find('iq test')[0], '#/tests/iq');
  assert.ok(find('anki').includes('#/my-cards'));
  // Tools and formulas are found by what they are for.
  assert.ok(find('pq-Formel', de).includes('#/calc/pq'));
  assert.equal(find('Wahrheitstabelle', de)[0], '#/calc/logic');
  assert.ok(find('vlsm').includes('#/calc/split'));
  assert.ok(find('ohmsches', de).includes('#/formulas/ohm'));
  assert.deepEqual(find(''), []);
  assert.deepEqual(find('a'), []);
  assert.deepEqual(find('zzzz'), []);
});
