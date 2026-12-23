import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRILLS } from './drills.ts';
import { DRILL_SHELVES, HAND_MADE, mixOf, type DrillShelf } from './places.ts';
import { mergeDrills, readDrills } from './smallRecords.ts';

test('every drill lies on exactly one shelf', () => {
  const all = [...DRILLS.map((d) => d.id), ...Object.values(HAND_MADE).flat(), 'graph'].sort();
  assert.deepEqual(Object.values(DRILL_SHELVES).flat().sort(), all);
});

test('only drills with one answer are mixed', () => {
  assert.ok(!mixOf('nets').includes('subnet') && mixOf('nets').includes('cidr'));
  assert.deepEqual(mixOf('mind'), []);
  for (const shelf of Object.keys(DRILL_SHELVES) as DrillShelf[]) for (const id of mixOf(shelf)) assert.ok(DRILLS.some((d) => d.id === id));
});

test('the day of the last practice is read, checked and joined', () => {
  const read = readDrills({ ohm: { solved: 3, best: 2, last: '2027-01-12' }, vat: { solved: 1, best: 1, last: 'soon' } });
  assert.equal(read.ohm!.last, '2027-01-12');
  assert.ok(!('last' in read.vat!));
  assert.equal(mergeDrills(read, { ohm: { solved: 1, best: 5, last: '2027-01-10' } }).ohm!.last, '2027-01-12');
  assert.ok(!('last' in mergeDrills({ vat: { solved: 1, best: 1 } }, { vat: { solved: 2, best: 1 } }).vat!));
});
