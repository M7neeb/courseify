import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocksFromText, isEmptyPage, joinPage, kindFromStart, mergePages, newBlock, newPage, notebooks, pageText, readPages, searchPages, tableRows, termsOf, writePage, type NotePage } from './pages.ts';

const at = (min: number) => new Date(Date.UTC(2027, 0, 12, 10, min));
const page = (texts: string[], min = 0): NotePage => newPage({ subject: 'ET', title: 'Ohm', blocks: texts.map((x) => newBlock('p', x, at(min))) }, at(min));
const texts = (p: NotePage) => p.blocks.map((b) => b.text);

test('writing dates only the blocks that changed and remembers the ones that are gone', () => {
  const first = page(['a', 'b', 'c']);
  const [a, b, c] = first.blocks as [any, any, any];
  const next = writePage(first, { blocks: [a, { ...c, text: 'c2' }] }, at(5));
  assert.equal(next.blocks[0], a);
  assert.equal(next.blocks[1]!.at, at(5).getTime());
  assert.deepEqual(next.cut, { [b.id]: at(5).getTime() });
  // Back again with Undo: it is no longer remembered as gone.
  assert.equal(writePage(next, { blocks: [a, b, next.blocks[1]!] }, at(6)).cut, undefined);
  assert.equal(writePage(next, { title: 'New' }, at(7)).title, 'New');
  assert.equal(writePage({ ...next, test: 't' }, { test: null }, at(7)).test, undefined);
  assert.deepEqual(readPages(JSON.parse(JSON.stringify([next]))), [next]);
});

test('a clock that stands still or was set back loses nothing', () => {
  const first = page(['a', 'b'], 10);
  const [a, b] = first.blocks as [any, any];
  for (const now of [at(10), at(3)]) {
    const next = writePage(first, { title: 'x', blocks: [{ ...a, text: 'typed later' }] }, now);
    assert.deepEqual(texts(joinPage(first, next)), ['typed later']);
    assert.equal(joinPage(next, first).title, 'x');
    const again = writePage(next, { blocks: [...next.blocks, b] }, now);
    assert.deepEqual(texts(joinPage(next, again)), ['typed later', 'b']);
  }
});

test('two devices that wrote on the same page keep both', () => {
  const base = page(['intro', 'middle', 'end']);
  const [intro, middle, end] = base.blocks as [any, any, any];
  const pc = writePage(base, { blocks: [intro, { ...middle, text: 'middle from the PC' }, newBlock('p', 'new on the PC', at(3)), end] }, at(3));
  const phone = writePage(base, { blocks: [intro, middle, { ...end, text: 'end from the phone' }, newBlock('p', 'new on the phone', at(9))] }, at(9));
  const joined = joinPage(pc, phone);
  assert.deepEqual(texts(joined), ['intro', 'middle from the PC', 'new on the PC', 'end from the phone', 'new on the phone']);
  assert.deepEqual(joinPage(phone, pc), joined);
  assert.deepEqual(joinPage(joined, phone), joined);
  assert.deepEqual(joinPage(joined, joined), joined);
  // Deleted on one side stays deleted, unless the other side wrote on it later.
  const cut = writePage(base, { blocks: [intro, end] }, at(4));
  assert.deepEqual(texts(joinPage(cut, base)), ['intro', 'end']);
  assert.deepEqual(texts(joinPage(cut, phone)), ['intro', 'end from the phone', 'new on the phone']);
  const later = writePage(base, { blocks: [intro, { ...middle, text: 'still needed' }, end] }, at(8));
  assert.deepEqual(texts(joinPage(cut, later)), ['intro', 'still needed', 'end']);
});

test('joining gives the same page whichever device does it, also by chance', () => {
  let seed = 3;
  const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  for (let round = 0; round < 200; round++) {
    const base = page(['a', 'b', 'c', 'd']);
    const edit = (min: number) => {
      const blocks = base.blocks.flatMap((b) => { const r = rnd(5); return r === 0 ? [] : r === 1 ? [{ ...b, text: `${b.text}${min}` }] : r === 2 ? [b, newBlock('p', `n${min}`, at(min))] : [b]; });
      return writePage(base, { blocks }, at(min));
    };
    const [x, y] = [edit(1 + rnd(20)), edit(1 + rnd(20))];
    const one = joinPage(x, y);
    assert.deepEqual(joinPage(y, x), one);
    assert.deepEqual(joinPage(one, x), one);
    assert.deepEqual(joinPage(y, one), one);
    assert.equal(new Set(one.blocks.map((b) => b.id)).size, one.blocks.length);
  }
});

test('a deleted page stays away unless it was written on later', () => {
  const p = page(['a']);
  assert.deepEqual(mergePages([], [p], { [`page:${p.id}`]: at(1).toISOString() }), []);
  const later = writePage(p, { title: 'More' }, at(2));
  assert.equal(mergePages([later], [], { [`page:${p.id}`]: at(1).toISOString() }).length, 1);
});

test('broken data is left out', () => {
  const good = page(['a']);
  const bad = [null, 3, { id: 'x' }, { ...good, id: 'y', createdAt: 'never' }, { ...good, id: 'z', blocks: [{ id: 'q', kind: 'nope', text: '' }, { id: 'r', kind: 'photo', text: '', photo: '../x' }, { id: 's', kind: 'p' }, { id: 't', kind: 'term', text: 'T' }, { id: 't', kind: 'p', text: 'twice' }] }];
  const read = readPages([good, ...bad]);
  assert.deepEqual(read.map((p) => p.id).sort(), [good.id, 'z'].sort());
  assert.deepEqual(read.find((p) => p.id === 'z')!.blocks, [{ id: 't', kind: 'term', text: 'T', more: '', at: 0 }]);
  assert.deepEqual(readPages('x'), []);
});

test('text, terms, search and notebooks', () => {
  const p = newPage({ subject: 'Elektrotechnik', title: 'Reihenschaltung', blocks: [newBlock('h', 'Regeln'), newBlock('nr', 'eins'), newBlock('nr', 'zwei'), newBlock('term', 'Strom', at(0), { more: 'überall gleich' }), newBlock('term', 'leer', at(0), { more: '' }), newBlock('key', 'R addieren'), newBlock('photo', '', at(0), { photo: 'p-abcd-efgh' })] }, at(0));
  assert.equal(pageText(p), '# Reihenschaltung\n## Regeln\n1. eins\n2. zwei\nStrom: überall gleich\nleer: \n> R addieren');
  assert.deepEqual(termsOf(p), [{ front: 'Strom', back: 'überall gleich' }]);
  const other = newPage({ subject: 'ET', title: 'Parallel', blocks: [newBlock('p', 'Reihenschaltung ist anders')] }, at(5));
  assert.deepEqual(searchPages([p, other], 'reihenschaltung').map((x) => x.title), ['Reihenschaltung', 'Parallel']);
  assert.deepEqual(searchPages([p, other], ''), []);
  const books = notebooks([p, other]);
  assert.equal(books[0]!.pages[0]!.title, 'Parallel');
  assert.ok(isEmptyPage(newPage({ subject: 'M' })) && !isEmptyPage(p));
});

test('lines become blocks, pasted lists and tables too', () => {
  assert.deepEqual(['# A', '- b', '1. c', '> d', '-e', '3,5 V', '10. Januar'].map((x) => kindFromStart(x)?.kind), ['h', 'li', 'nr', 'key', undefined, undefined, 'nr']);
  const got = blocksFromText('# Titel\n\nText hier\n• eins\n2) zwei\nU\tI\n1\t2\n\nEnde');
  assert.deepEqual(got.map((b) => [b.kind, b.text]), [['h', 'Titel'], ['p', 'Text hier'], ['li', 'eins'], ['nr', 'zwei'], ['table', 'U | I\n1 | 2'], ['p', 'Ende']]);
  assert.equal(new Set(got.map((b) => b.id)).size, got.length);
  assert.deepEqual(tableRows('| a | b |\n|---|---|\n1 ; 2 ; 3'), [['a', 'b', ''], ['1', '2', '3']]);
});
