import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toolById } from './calc/tools.ts';
import { CATALOG_INFO } from './catalogEntries.ts';
import { ALL_AS_CARDS, layNews, NEWS, NEWS_GROUPS, NEWS_PICTURES, newsByDay, newsSince, type NewsItem, type Release } from './news.ts';
import { PLACES } from './places.ts';
import { formatHash, parseHash } from './router.ts';
import { compareVersions, VERSION } from './version.ts';

const items = NEWS.flatMap((r) => r.items);
const ids = (list: readonly NewsItem[]) => list.map((x) => x.id);
const make = (n: number, patch: (i: number) => Partial<NewsItem> = () => ({})): NewsItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `n${i}`, group: NEWS_GROUPS[i % NEWS_GROUPS.length]!, title: { en: 'a', de: 'b' }, en: ['a'], de: ['b'], ...patch(i) }));

test('this version has its news, and the list is newest first', () => {
  assert.equal(NEWS[0]!.version, VERSION, `write down what is new in ${VERSION} in core/news.ts`);
  for (const r of NEWS) {
    assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(r.items.length > 0, `${r.version} says nothing`);
  }
  for (let i = 1; i < NEWS.length; i += 1) {
    assert.ok(compareVersions(NEWS[i - 1]!.version, NEWS[i]!.version) > 0, `${NEWS[i]!.version} is out of order`);
    assert.ok(NEWS[i - 1]!.date >= NEWS[i]!.date, `${NEWS[i]!.version} has a later date than the version after it`);
  }
  assert.equal(new Set(ids(items)).size, items.length, 'an id is used twice');
});

test('every entry is written in both languages, and short', () => {
  for (const x of items) {
    assert.ok(x.title.en.trim() && x.title.de.trim(), x.id);
    assert.notEqual(x.title.en, x.title.de, `${x.id}: the same title in both languages`);
    assert.ok(x.en.length > 0 && x.en.length === x.de.length, `${x.id}: not the same lines in both languages`);
    x.en.forEach((line, i) => assert.ok(line.trim() && x.de[i]!.trim() && line !== x.de[i], `${x.id}, line ${i + 1}`));
    for (const title of [x.title.en, x.title.de]) {
      assert.ok(title.length <= 46, `${x.id}: "${title}" is too long for two lines on a phone`);
      assert.doesNotMatch(title, /\d+\.\d+/, `${x.id}: a version number in the title`);
    }
    for (const line of [...x.en, ...x.de]) {
      assert.ok(line.length <= 170, `${x.id}: "${line}" is too long`);
      assert.doesNotMatch(line, /\p{Extended_Pictographic}|—/u, x.id);
    }
    assert.ok(!x.picture || typeof x.picture === 'object' || NEWS_PICTURES.includes(x.picture));
  }
});

test('every "Show me" leads to a place that exists', () => {
  const places = new Set(PLACES.map((p) => p.href));
  const sections = readFileSync(new URL('../features/settings/Settings.svelte', import.meta.url), 'utf8');
  for (const { id, show, picture } of items) {
    if (typeof picture === 'object') assert.ok(CATALOG_INFO.some((c) => c.id === picture.course), `${id}: no course ${picture.course}`);
    if (show === undefined) continue;
    if (typeof show === 'object') {
      if ('course' in show && show.id) assert.ok(CATALOG_INFO.some((c) => c.id === show.id), `${id}: no course ${show.id}`);
      continue;
    }
    assert.equal(formatHash(parseHash(show)), show, `${id}: ${show} is no address of the app`);
    const [, name, second, third] = show.split('/');
    if (name === 'settings' && second) assert.ok(sections.includes(`['${third}',`), `${id}: Settings has no part ${third}`);
    else if (name === 'calc' && second && second !== 'plot') assert.ok(toolById(second), `${id}: no tool ${second}`);
    else if (!show.startsWith('#/my-cards/new/') && !show.startsWith('#/drills/in-')) assert.ok(places.has(show), `${id}: ${show} is not in the list of places`);
  }
});

test('only what is newer than the version last seen counts, several updates together', () => {
  const list: Release[] = [
    { version: '1.100.0', date: '2026-01-03', items: make(1) },
    { version: '1.99.1', date: '2026-01-02', items: make(2, (i) => ({ id: `b${i}` })) },
    { version: '1.99.0', date: '2026-01-01', items: make(1, () => ({ id: 'c' })) }
  ];
  assert.deepEqual(ids(newsSince('1.99.0', list)), ['n0', 'b0', 'b1']);
  assert.deepEqual(ids(newsSince('1.100.0', list)), []);
  assert.deepEqual(ids(newsSince('2.0.0', list)), []);
  assert.deepEqual(newsSince(VERSION), []);
});

test('up to eight things each get a card', () => {
  for (const n of [1, 5, ALL_AS_CARDS]) {
    const laid = layNews(make(n));
    assert.equal(laid.cards.length, n);
    assert.deepEqual(laid.groups, []);
  }
});

test('with more, three to six get a card and nothing is left out of the groups', () => {
  const cases = [
    make(9),
    make(20, (i) => ({ show: '#/calc', ...(i % 2 ? { big: true as const } : {}) })),
    make(20, (i) => ({ show: '#/calc', ...(i === 7 ? { big: true as const } : {}) })),
    items,
    ...NEWS.map((r) => newsSince(r.version))
  ];
  for (const list of cases) {
    const laid = layNews(list);
    const all = [...laid.cards, ...laid.groups.flatMap((g) => g.items)];
    assert.deepEqual(ids(all).sort(), ids(list).sort());
    if (list.length <= ALL_AS_CARDS) continue;
    assert.ok(laid.cards.length <= 6);
    if (list.some((x) => x.show)) assert.ok(laid.cards.length >= 3);
    for (const g of laid.groups) assert.ok(g.items.length > 0 && g.items.every((x) => x.group === g.group));
  }
  // The big ones come first.
  assert.ok(layNews(cases[2]!).cards.some((x) => x.id === 'n7'));
});

test('all of it by date holds every entry once', () => {
  const days = newsByDay();
  assert.deepEqual(ids(days.flatMap((d) => [...d.cards, ...d.rows])).sort(), ids(items).sort());
  assert.deepEqual(days.map((d) => d.date), [...new Set(NEWS.map((r) => r.date))].sort().reverse());
});
