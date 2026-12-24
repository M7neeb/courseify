import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDrillAnswer, seededRng, type Level } from './drills.ts';
import { DRILL_SHELVES } from './places.ts';
import { withoutCapitals } from './spelling.ts';
import { makeSheet, newSeed, readSheet, roomFor, SHEET_COUNTS, SHEET_SHELVES, sheetDrills, sheetId, type SheetItem, type SheetSpec } from './worksheet.ts';

const asked = (x: SheetItem) => (x.kind === 'problem' ? JSON.stringify(x.problem.prompt) : x.kind === 'verb' ? x.verb.base : `${x.drill} ${x.task.text}`);
const spec = (patch: Partial<SheetSpec> = {}): SheetSpec => ({ shelf: 'maths', drills: sheetDrills('maths'), level: 2, count: 10, seed: 'K3F9', ...patch });

test('the address of a sheet brings back the very same one', () => {
  for (const shelf of SHEET_SHELVES)
    for (const level of [1, 2, 3] as Level[]) {
      const one = spec({ shelf, drills: sheetDrills(shelf).slice(0, 2), level, count: 16 });
      const again = readSheet(sheetId(one), 'XXXX');
      assert.ok(again.made);
      assert.deepEqual(again.spec, one);
      assert.deepEqual(makeSheet(again.spec), makeSheet(one));
    }
  assert.equal(sheetId(spec()), 'sheet.maths.2.10.K3F9');
  assert.notDeepEqual(makeSheet(spec()), makeSheet(spec({ seed: 'K3FA' })));
});

test('every topic fills a sheet without asking anything twice, and every chosen kind is on it', () => {
  for (const shelf of SHEET_SHELVES)
    for (const level of [1, 2, 3] as Level[])
      for (const count of SHEET_COUNTS) {
        const drills = sheetDrills(shelf);
        const items = makeSheet(spec({ shelf, drills, level, count }));
        assert.equal(items.length, count, `${shelf} ${level} ${count}`);
        assert.equal(new Set(items.map(asked)).size, count, `${shelf} ${level}: something twice`);
        if (count >= drills.length) for (const d of drills) assert.ok(items.some((x) => x.drill === d), `${shelf}: ${d} is missing`);
        for (const x of items) {
          if (x.kind === 'problem') assert.ok(checkDrillAnswer(x.problem, x.problem.answer) && roomFor(x) >= 2 && roomFor(x) <= 7);
        }
      }
});

test('one kind alone gives as many as there are', () => {
  for (const shelf of SHEET_SHELVES)
    for (const drill of sheetDrills(shelf))
      for (const level of [1, 2, 3] as Level[]) {
        const n = makeSheet(spec({ shelf, drills: [drill], level, count: 24 })).length;
        assert.ok(n >= 6, `${drill} ${level}: only ${n}`);
      }
});

test('a sentence on the sheet does not give away its solution', () => {
  for (const level of [1, 2, 3] as Level[]) {
    for (const x of makeSheet(spec({ shelf: 'languages', drills: ['commas', 'capitals', 'wordpairs'], level, count: 24 }))) {
      assert.ok(x.kind === 'sentence');
      if (x.drill === 'commas') assert.doesNotMatch(x.shown, /,/);
      if (x.drill === 'commas' && x.right.includes(',')) assert.notEqual(x.shown, x.right);
      // Some sentences have nothing to change; the others must not show it.
      if (x.drill === 'capitals') assert.equal(withoutCapitals(x.right).words.join(' '), x.shown);
      if (x.drill === 'wordpairs') {
        assert.match(x.shown, /___/);
        assert.doesNotMatch(x.right, /___/);
        assert.ok(x.right.includes(x.task.words![0]!));
      }
    }
  }
});

test('an address can name just a topic or a drill, and nonsense still gives a sheet', () => {
  assert.deepEqual(readSheet('sheet.physics', 'AAAA'), { spec: { shelf: 'physics', drills: sheetDrills('physics'), level: 1, count: 10, seed: 'AAAA' }, made: false });
  assert.deepEqual(readSheet('sheet.vat', 'AAAA').spec, { shelf: 'business', drills: ['vat'], level: 1, count: 10, seed: 'AAAA' });
  assert.equal(readSheet('sheet.verbs', 'AAAA').spec.shelf, 'languages');
  for (const id of ['sheet', 'sheet.x.9.77.<b>.y', 'sheet.maths.2.10.k3f9', 'sheet.mind']) {
    const { spec: s, made } = readSheet(id, 'AAAA');
    assert.equal(made, false, id);
    assert.equal(s.seed, 'AAAA');
    assert.ok(makeSheet(s).length > 0);
  }
  for (const s of SHEET_SHELVES) assert.ok(s in DRILL_SHELVES);
});

test('a new number has four signs that cannot be mixed up on paper', () => {
  const rng = seededRng(1);
  for (let i = 0; i < 300; i += 1) assert.match(newSeed(rng), /^[ACDEFHKMNPRTUVWXY34679]{4}$/);
});
