// Ratings against the bots, one per speed, worked out with Glicko like chess.com. Each rating
// carries a deviation (rd): how unsure it still is. A new rating moves a lot, a settled one
// little, and a long break makes it unsure again. Pure functions; the store saves the result.

import type { ChessRecord, PoolRating, RatingPool } from './types.ts';
import type { TimeControl } from './clock.ts';

export const RATING_POOLS: RatingPool[] = ['bullet', 'blitz', 'rapid', 'untimed'];

export const START_RATING = 800;
export const START_RD = 250;
/** The rd never drops below this, so ratings keep moving a little. */
export const MIN_RD = 45;
/** Bot ratings are estimates; treat them as fairly but not fully certain. */
export const BOT_RD = 60;
/** Above this rd a rating is provisional and shown with a question mark. */
export const PROVISIONAL_RD = 110;
/** How fast unsureness comes back during a break, per day (Glicko's c). */
const RD_PER_DAY = 10;
const HISTORY_MAX = 300;
const Q = Math.LN10 / 400;
const DAY = 86_400_000;

export type TimeCategory = 'bullet' | 'blitz' | 'rapid' | 'classical';

/** chess.com's grouping by the expected length of a game (base + 40 increments). Kept here and
 *  not in clock.ts so the rating code does not pull in the chess rules. */
export function timeCategory(tc: TimeControl): TimeCategory {
  const total = tc.base + 40 * tc.inc;
  if (total < 180) return 'bullet';
  if (total < 600) return 'blitz';
  if (total < 3600) return 'rapid';
  return 'classical';
}

/** Which rating a game counts for. Classical-length games count as rapid, as on chess.com. */
export function poolFor(time: TimeControl | null | undefined): RatingPool {
  if (!time) return 'untimed';
  const c = timeCategory(time);
  return c === 'classical' ? 'rapid' : c;
}

/** The rd now, after the break since the last game. */
export function currentRd(r: Pick<PoolRating, 'rd' | 'at'>, now: Date = new Date()): number {
  const days = Math.max(0, (now.getTime() - Date.parse(r.at)) / DAY);
  if (!Number.isFinite(days)) return r.rd;
  return Math.min(START_RD, Math.sqrt(r.rd ** 2 + RD_PER_DAY ** 2 * days));
}

export function isProvisional(r: Pick<PoolRating, 'rd' | 'at'> | undefined, now: Date = new Date()): boolean {
  return !r || currentRd(r, now) > PROVISIONAL_RD;
}

function g(rd: number): number {
  return 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / (Math.PI * Math.PI));
}

/** One Glicko step against one opponent. Score: 1 win, 0.5 draw, 0 loss. */
export function glicko(me: { value: number; rd: number }, opponent: { value: number; rd: number }, score: number): { value: number; rd: number } {
  const gj = g(opponent.rd);
  const expected = 1 / (1 + 10 ** ((-gj * (me.value - opponent.value)) / 400));
  const d2 = 1 / (Q * Q * gj * gj * expected * (1 - expected));
  const denom = 1 / (me.rd * me.rd) + 1 / d2;
  return {
    value: me.value + (Q / denom) * gj * (score - expected),
    rd: Math.max(MIN_RD, Math.sqrt(1 / denom))
  };
}

/** A pool's rating before its first game: from the old single rating when there is one. */
export function startingRating(record: Pick<ChessRecord, 'rating'>, at: string): PoolRating {
  const legacy = record.rating;
  const value = legacy ? legacy.value : START_RATING;
  const rd = !legacy ? START_RD : legacy.games >= 20 ? 80 : legacy.games >= 10 ? 120 : 200;
  return { value, rd, games: 0, peak: value, won: 0, lost: 0, drawn: 0, at, history: [] };
}

/** The pool's rating as it stands, a fresh one when the pool has no games yet. */
export function poolRating(record: ChessRecord, pool: RatingPool, now: Date = new Date()): PoolRating {
  return record.ratings?.[pool] ?? startingRating(record, now.toISOString());
}

/** What a win, a draw and a loss against a bot would do to the rating, shown before a game. */
export function previewChanges(r: PoolRating, botElo: number, now: Date = new Date()): { win: number; draw: number; loss: number } {
  const me = { value: r.value, rd: currentRd(r, now) };
  const opp = { value: botElo, rd: BOT_RD };
  const step = (s: number) => Math.round(glicko(me, opp, s).value) - Math.round(r.value);
  return { win: step(1), draw: step(0.5), loss: step(0) };
}

/** The rating after a game. `change` is what the player sees ("+12"). */
export function applyResult(
  r: PoolRating,
  bot: { id: string; elo: number },
  score: number,
  at: string
): { next: PoolRating; change: number } {
  const now = new Date(at);
  const stepped = glicko({ value: r.value, rd: currentRd(r, now) }, { value: bot.elo, rd: BOT_RD }, score);
  const value = Math.max(100, Math.round(stepped.value));
  const change = value - Math.round(r.value);
  const next: PoolRating = {
    value,
    rd: Math.round(stepped.rd * 10) / 10,
    games: r.games + 1,
    peak: Math.max(r.peak, value),
    won: r.won + (score === 1 ? 1 : 0),
    lost: r.lost + (score === 0 ? 1 : 0),
    drawn: r.drawn + (score === 0.5 ? 1 : 0),
    at,
    history: [...r.history, { at, value }].slice(-HISTORY_MAX)
  };
  const best = score === 1 && (!r.bestWin || bot.elo > r.bestWin.elo) ? { botId: bot.id, elo: bot.elo, at } : r.bestWin;
  if (best) next.bestWin = best;
  return { next, change };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A stored or imported pool rating, checked field by field; undefined when it is not one. */
export function readPool(raw: unknown): PoolRating | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  if (!isNum(o.value) || !isNum(o.games)) return undefined;
  const history = Array.isArray(o.history)
    ? (o.history as unknown[]).filter((h): h is { at: string; value: number } => !!h && typeof h === 'object' && typeof (h as { at?: unknown }).at === 'string' && isNum((h as { value?: unknown }).value))
    : [];
  const out: PoolRating = {
    value: o.value,
    rd: isNum(o.rd) ? Math.min(START_RD, Math.max(MIN_RD, o.rd)) : START_RD,
    games: o.games,
    peak: isNum(o.peak) ? o.peak : o.value,
    won: isNum(o.won) ? o.won : 0,
    lost: isNum(o.lost) ? o.lost : 0,
    drawn: isNum(o.drawn) ? o.drawn : 0,
    at: typeof o.at === 'string' ? o.at : new Date(0).toISOString(),
    history: history.slice(-HISTORY_MAX)
  };
  const b = o.bestWin as Record<string, unknown> | undefined;
  if (b && typeof b.botId === 'string' && isNum(b.elo) && typeof b.at === 'string') out.bestWin = { botId: b.botId, elo: b.elo, at: b.at };
  return out;
}

/** Every pool of a stored record that reads as a rating. */
export function readPools(raw: unknown): ChessRecord['ratings'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: NonNullable<ChessRecord['ratings']> = {};
  for (const pool of RATING_POOLS) {
    const r = readPool((raw as Record<string, unknown>)[pool]);
    if (r) out[pool] = r;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Two devices' ratings for one pool: the one with more games wins, the best ever is kept. */
export function mergePool(a: PoolRating | undefined, b: PoolRating | undefined): PoolRating | undefined {
  if (!a || !b) return a ?? b;
  const pick = b.games > a.games || (b.games === a.games && b.at > a.at) ? b : a;
  const wins = [a.bestWin, b.bestWin].filter((w): w is NonNullable<PoolRating['bestWin']> => !!w);
  const bestWin = wins.sort((x, y) => y.elo - x.elo)[0];
  return { ...pick, peak: Math.max(a.peak, b.peak, pick.value), ...(bestWin ? { bestWin } : {}) };
}

/** The pool with the most rated games, to show as "your rating" when no speed is picked. */
export function mainPool(record: ChessRecord): RatingPool | undefined {
  let best: RatingPool | undefined;
  for (const pool of RATING_POOLS) {
    const r = record.ratings?.[pool];
    if (r && (!best || r.games > (record.ratings?.[best]?.games ?? 0))) best = pool;
  }
  return best;
}

/** A rating as shown: "1034", or "1034?" while it is still provisional. */
export function ratingText(r: Pick<PoolRating, 'value' | 'rd' | 'at'>, now: Date = new Date()): string {
  return String(Math.round(r.value)) + (isProvisional(r, now) ? '?' : '');
}
