import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVITIES, ACTIVITIES_PER_PAGE, AREAS, areaScores, startInterests, topAreas, type Area } from './interests.ts';
import { AREA_NORMS, TRAIT_NORMS } from './norms.ts';
import { finishRun, firstOpenPage, outOf100, rateAt } from './questionnaire.ts';

const NOW = new Date('2026-12-22T00:00:00.000Z');
const fill = (value: (area: Area, i: number) => number) => ACTIVITIES.reduce((r, a, i) => rateAt(r, i, value(a.area, i)), startInterests(NOW, () => 0.5));

test('forty-eight different activities, eight per area, two of each area on every page', () => {
  assert.equal(ACTIVITIES.length, 48);
  assert.equal(new Set(ACTIVITIES.map((a) => a.en)).size, 48);
  assert.equal(new Set(ACTIVITIES.map((a) => a.de)).size, 48);
  for (let p = 0; p < 4; p++) {
    const page = ACTIVITIES.slice(p * ACTIVITIES_PER_PAGE, (p + 1) * ACTIVITIES_PER_PAGE);
    for (const area of AREAS) assert.equal(page.filter((a) => a.area === area).length, 2);
  }
});

test('each area is averaged on its own and the strongest comes first', () => {
  const scores = areaScores(fill((area) => (area === 'office' ? 5 : area === 'social' ? 4 : 2)));
  assert.deepEqual(scores.slice(0, 2).map((s) => [s.area, s.mean]), [['office', 5], ['social', 4]]);
  assert.deepEqual(topAreas(scores), ['office']);
  assert.ok(scores.slice(2).every((s) => s.mean === 2));
});

test('areas about level with the strongest are named together', () => {
  const scores = areaScores(fill((area, i) => (area === 'office' ? 5 : area === 'social' ? (i < 12 ? 4 : 5) : 2)));
  assert.deepEqual(topAreas(scores), ['office', 'social']);
});

test('no area is named when none stands out', () => {
  assert.deepEqual(topAreas(areaScores(fill(() => 4))), []);
  assert.deepEqual(topAreas(areaScores(fill((area) => (area === 'office' ? 3 : 1)))), []);
  assert.deepEqual(topAreas(areaScores(fill((area) => (area === 'office' || area === 'social' ? 1 : 5)))), []);
});

test('a run opens at the first gap and finishes once it is full', () => {
  let r = startInterests(NOW, () => 0.5);
  assert.equal(firstOpenPage(r, ACTIVITIES_PER_PAGE), 0);
  for (let i = 0; i < 47; i++) r = rateAt(r, i, 3);
  assert.equal(finishRun(r, NOW).finishedAt, undefined);
  r = rateAt(r, 47, 3);
  assert.equal(firstOpenPage(r, ACTIVITIES_PER_PAGE), 3);
  r = finishRun(r, NOW);
  assert.equal(r.finishedAt, NOW.toISOString());
  assert.equal(rateAt(r, 0, 1), r);
});

test('the comparison tables cover every total and never go down', () => {
  for (const [tables, length] of [[TRAIT_NORMS, 41], [AREA_NORMS, 33]] as const) {
    for (const row of Object.values(tables)) {
      assert.equal(row.length, length);
      assert.ok(row.every((v, i) => i === 0 || v >= row[i - 1]));
    }
  }
});

test('nobody is above everyone or below everyone', () => {
  assert.equal(outOf100(AREA_NORMS.social, 8, 8), 1);
  assert.equal(outOf100(AREA_NORMS.office, 8, 40), 99);
  assert.equal(outOf100(AREA_NORMS.practical, 8, 16), 52);
});
