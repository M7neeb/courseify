import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyResult, currentRd, glicko, isProvisional, mainPool, mergePool, poolFor, poolRating, previewChanges, ratingText, readPool, readPools, startingRating, START_RATING, START_RD } from './rating.ts';
import type { ChessRecord, PoolRating } from './types.ts';

const AT = '2026-12-01T12:00:00.000Z';

function settled(value: number, extra: Partial<PoolRating> = {}): PoolRating {
  return { value, rd: 60, games: 50, peak: value, won: 25, lost: 20, drawn: 5, at: AT, history: [], ...extra };
}

test('games count for the rating of their speed; long games count as rapid', () => {
  assert.equal(poolFor(null), 'untimed');
  assert.equal(poolFor({ base: 60, inc: 0 }), 'bullet');
  assert.equal(poolFor({ base: 180, inc: 2 }), 'blitz');
  assert.equal(poolFor({ base: 600, inc: 0 }), 'rapid');
  assert.equal(poolFor({ base: 1800, inc: 30 }), 'rapid');
});

test('glicko: an even game moves both ways the same, and a new rating moves much more', () => {
  const win = glicko({ value: 1500, rd: 60 }, { value: 1500, rd: 60 }, 1);
  const loss = glicko({ value: 1500, rd: 60 }, { value: 1500, rd: 60 }, 0);
  const draw = glicko({ value: 1500, rd: 60 }, { value: 1500, rd: 60 }, 0.5);
  assert.ok(Math.abs(win.value - 1500 - (1500 - loss.value)) < 1e-9);
  assert.ok(Math.abs(draw.value - 1500) < 1e-9);
  assert.ok(win.rd < 60, 'a game makes the rating surer');
  const fresh = glicko({ value: 1500, rd: START_RD }, { value: 1500, rd: 60 }, 1);
  assert.ok(fresh.value - 1500 > 100, `first win moves a lot (${fresh.value - 1500})`);
  assert.ok(win.value - 1500 < 15, `settled win moves a little (${win.value - 1500})`);
});

test('glicko matches the worked example from Glickman’s paper for one opponent', () => {
  // Player 1500 rd 200 beats a 1400 rd 30: r' ≈ 1563.6 in the paper's one-game case.
  const r = glicko({ value: 1500, rd: 200 }, { value: 1400, rd: 30 }, 1);
  assert.ok(Math.abs(r.value - 1563.6) < 0.5, String(r.value));
});

test('beating a much stronger bot gains more than beating a weaker one', () => {
  const me = settled(1000);
  const strong = applyResult(me, { id: 'a', elo: 1400 }, 1, AT).change;
  const weak = applyResult(me, { id: 'b', elo: 600 }, 1, AT).change;
  assert.ok(strong > weak && weak >= 0, `${strong} vs ${weak}`);
  assert.ok(applyResult(me, { id: 'b', elo: 600 }, 0, AT).change < applyResult(me, { id: 'a', elo: 1400 }, 0, AT).change);
});

test('applyResult counts the game, the record, the peak, the history and the best win', () => {
  const start = settled(1000, { peak: 1100, bestWin: { botId: 'x', elo: 900, at: AT } });
  const { next, change } = applyResult(start, { id: 'lena', elo: 1200 }, 1, '2026-12-02T10:00:00.000Z');
  assert.equal(next.games, 51);
  assert.equal(next.won, 26);
  assert.equal(next.value, 1000 + change);
  assert.equal(next.peak, 1100);
  assert.deepEqual(next.history.at(-1), { at: '2026-12-02T10:00:00.000Z', value: next.value });
  assert.deepEqual(next.bestWin, { botId: 'lena', elo: 1200, at: '2026-12-02T10:00:00.000Z' });
  const lost = applyResult(next, { id: 'm', elo: 2000 }, 0, '2026-12-03T10:00:00.000Z').next;
  assert.equal(lost.lost, 21);
  assert.equal(lost.bestWin?.botId, 'lena', 'a loss never changes the best win');
  const drew = applyResult(lost, { id: 'm', elo: 2000 }, 0.5, '2026-12-04T10:00:00.000Z').next;
  assert.equal(drew.drawn, 6);
});

test('the rating never drops below 100 and the history keeps the last 300', () => {
  assert.equal(applyResult(settled(110, { rd: 350 }), { id: 'x', elo: 100 }, 0, AT).next.value, 100);
  const long = settled(1000, { history: Array.from({ length: 300 }, (_, i) => ({ at: AT, value: i })) });
  const h = applyResult(long, { id: 'x', elo: 1000 }, 1, AT).next.history;
  assert.equal(h.length, 300);
  assert.equal(h[0]?.value, 1);
});

test('a break makes the rating unsure again, up to the start value', () => {
  const r = settled(1200, { rd: 60 });
  assert.equal(currentRd(r, new Date(AT)), 60);
  const later = currentRd(r, new Date(Date.parse(AT) + 60 * 86_400_000));
  assert.ok(later > 60 && later < 120, String(later));
  assert.equal(currentRd(r, new Date(Date.parse(AT) + 5000 * 86_400_000)), START_RD);
  assert.equal(isProvisional(r, new Date(AT)), false);
  assert.equal(isProvisional(undefined), true);
  assert.equal(isProvisional({ rd: 200, at: AT }, new Date(AT)), true);
});

test('preview shows what a win, draw and loss would do, and agrees with the real result', () => {
  const r = settled(900);
  const p = previewChanges(r, 1100, new Date(AT));
  assert.ok(p.win > 0 && p.loss < 0 && p.draw > 0, JSON.stringify(p));
  assert.equal(p.win, applyResult(r, { id: 'x', elo: 1100 }, 1, AT).change);
  assert.equal(p.loss, applyResult(r, { id: 'x', elo: 1100 }, 0, AT).change);
  assert.equal(p.draw, applyResult(r, { id: 'x', elo: 1100 }, 0.5, AT).change);
});

test('the old single rating seeds every speed; without one the start is 800 and unsure', () => {
  const none = startingRating({}, AT);
  assert.equal(none.value, START_RATING);
  assert.equal(none.rd, START_RD);
  const old = startingRating({ rating: { value: 1234, games: 25, peak: 1300 } }, AT);
  assert.equal(old.value, 1234);
  assert.equal(old.rd, 80);
  assert.equal(old.games, 0);
  assert.equal(startingRating({ rating: { value: 900, games: 3, peak: 900 } }, AT).rd, 200);
  const record: ChessRecord = { endgames: {}, rating: { value: 1234, games: 25, peak: 1300 }, ratings: { blitz: settled(1500) } };
  assert.equal(poolRating(record, 'blitz').value, 1500);
  assert.equal(poolRating(record, 'rapid').value, 1234);
});

test('readPool keeps good fields, fills missing ones and rejects junk', () => {
  assert.equal(readPool(null), undefined);
  assert.equal(readPool({ value: 'x', games: 1 }), undefined);
  const r = readPool({ value: 1000, games: 3, rd: 9999, history: [{ at: AT, value: 990 }, { bad: 1 }], bestWin: { botId: 'a', elo: 900, at: AT } });
  assert.ok(r);
  assert.equal(r.rd, START_RD);
  assert.equal(r.peak, 1000);
  assert.equal(r.won, 0);
  assert.deepEqual(r.history, [{ at: AT, value: 990 }]);
  assert.equal(r.bestWin?.elo, 900);
  assert.deepEqual(Object.keys(readPools({ blitz: { value: 1, games: 1 }, nonsense: { value: 1, games: 1 } }) ?? {}), ['blitz']);
  assert.equal(readPools({}), undefined);
});

test('merging two devices keeps the rating with more games and the best of both', () => {
  const a = settled(1000, { games: 10, peak: 1300, bestWin: { botId: 'x', elo: 1400, at: AT } });
  const b = settled(1100, { games: 12, peak: 1150 });
  const m = mergePool(a, b)!;
  assert.equal(m.value, 1100);
  assert.equal(m.peak, 1300);
  assert.equal(m.bestWin?.elo, 1400);
  assert.equal(mergePool(undefined, b), b);
  assert.equal(mergePool(a, undefined), a);
});

test('the main rating is the speed played most', () => {
  assert.equal(mainPool({ endgames: {} }), undefined);
  assert.equal(mainPool({ endgames: {}, ratings: { blitz: settled(1, { games: 3 }), rapid: settled(1, { games: 9 }) } }), 'rapid');
});

test('a provisional rating shows a question mark', () => {
  assert.equal(ratingText(settled(1034), new Date(AT)), '1034');
  assert.equal(ratingText({ value: 812.4, rd: 300, at: AT }, new Date(AT)), '812?');
});
