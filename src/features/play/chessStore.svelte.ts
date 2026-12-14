// The Chess section's data: saved games against the bots, endgame records, and the game review
// analysis, which keeps running in the background while the app is open and saves as it goes.

import { Chess, type Square } from 'chess.js';
import { storage } from '../../core/storage.ts';
import { SYNCED_EVENT } from '../../core/syncMerge.ts';
import { reviewGame, terminalEval } from '../../core/review.ts';
import { FRIEND, earnedAchievements, unlock, type ReviewSummary } from '../../core/achievements.ts';
import { bookMove, botById, botSearch, fallbackLevel, lineScore, pickStyledMove, pickWeakMove, styleBonus } from '../../core/bots.ts';
import { canMate } from '../../core/clock.ts';
import { applyResult, poolFor, poolRating } from '../../core/rating.ts';
import { START_FEN } from '../../core/chess.ts';
import { emptyArcade, type ArcadeRecord } from '../../core/arcade.ts';
import type { ChessRecord, PositionEval, PuzzleRecord, SavedGame } from '../../core/types.ts';
import { analyse, type EngineLine } from '../../ui/chess/stockfish.ts';
import { think } from '../../ui/chess/engine.ts';
import { chessPrefs, type ReviewDepth } from '../../ui/chess/prefs.svelte.ts';

/**
 * How deep the review looks at every position, and the most time one position may take. On a
 * fast computer a deep position takes about a second; phones are slower.
 */
export const REVIEW_LEVELS: Record<ReviewDepth, { depth: number; movetime: number }> = {
  quick: { depth: 14, movetime: 2500 },
  deep: { depth: 18, movetime: 6000 }
};

export const chess = $state({
  loaded: false,
  games: [] as SavedGame[],
  record: { endgames: {} } as ChessRecord,
  /** Review progress per game id: positions done and total. */
  analysing: {} as Record<string, { done: number; total: number; failed?: boolean; running?: boolean }>,
  /** Achievements just earned, waiting to be shown. */
  fresh: [] as string[],
  /** A position sent from the analysis board, to start the next bot game from. */
  startFen: null as string | null
});

let loading: Promise<void> | null = null;

export function loadChess(): Promise<void> {
  loading ??= (async () => {
    try {
      const [games, record] = await Promise.all([storage.listGames(), storage.getChess()]);
      chess.games = games.sort((a, b) => (b.startedAt < a.startedAt ? -1 : 1));
      chess.record = record;
      // The first time achievements exist, everything already earned is dated quietly.
      if (!record.achievements) await checkAchievements(true);
    } catch {
      // Storage blocked: the section still works, games are just not kept.
    }
    chess.loaded = true;
  })();
  return loading;
}

// A sync may have brought games from the other device.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (!chess.loaded) return;
    loading = null;
    void loadChess();
  });
}

export function gameById(id: string): SavedGame | undefined {
  return chess.games.find((g) => g.id === id);
}

/** The unfinished game against a bot, if one is waiting to be continued. */
export function unfinishedGame(): SavedGame | undefined {
  return chess.games.find((g) => !g.result && g.botId !== FRIEND);
}

/** The unfinished pass and play game, if any. */
export function unfinishedFriendGame(): SavedGame | undefined {
  return chess.games.find((g) => !g.result && g.botId === FRIEND);
}

// Reviews worked out for the achievements, kept until the game's verdicts change.
const reviewCache = new Map<string, { key: string; review: ReviewSummary }>();

function reviewFor(g: SavedGame): ReviewSummary | null {
  if (!isReviewed(g)) return null;
  const key = `${g.moves.length}:${(g.evals ?? []).reduce((sum, e) => sum + evalDepth(e), 0)}`;
  const hit = reviewCache.get(g.id);
  if (hit?.key === key) return hit.review;
  const full = reviewGame(g.startFen, g.moves, g.evals ?? [], g.startFen === START_FEN);
  const review: ReviewSummary = { moves: full.moves.map((m) => ({ color: m.color, kind: m.kind })), accuracy: full.accuracy };
  reviewCache.set(g.id, { key, review });
  return review;
}

/** Dates newly earned achievements and queues them for the pop-up. */
export async function checkAchievements(quiet = false): Promise<void> {
  const earned = earnedAchievements(chess.games, chess.record, reviewFor);
  const { next, fresh } = unlock(chess.record.achievements, earned, new Date().toISOString());
  if (fresh.length === 0 && chess.record.achievements) return;
  chess.record.achievements = next;
  if (!quiet) chess.fresh = [...chess.fresh, ...fresh];
  try {
    await storage.saveChess($state.snapshot(chess.record) as ChessRecord);
  } catch {
    /* shown, but not kept */
  }
}

export async function saveGame(game: SavedGame): Promise<void> {
  const plain = $state.snapshot(game) as SavedGame;
  const i = chess.games.findIndex((g) => g.id === game.id);
  if (i >= 0) chess.games[i] = plain;
  else chess.games = [plain, ...chess.games];
  try {
    await storage.saveGame(plain);
  } catch {
    /* not kept, but the game goes on */
  }
  if (plain.result && plain.finishedAt) await checkAchievements();
}

export async function deleteGame(id: string): Promise<void> {
  chess.games = chess.games.filter((g) => g.id !== id);
  try {
    await storage.deleteGame(id);
  } catch {
    /* already gone from the list */
  }
}

export async function recordEndgame(id: string, moves: number): Promise<void> {
  const old = chess.record.endgames[id];
  const bestMoves = old?.bestMoves !== undefined ? Math.min(old.bestMoves, moves) : moves;
  chess.record.endgames[id] = { done: true, bestMoves, at: new Date().toISOString() };
  try {
    await storage.saveChess($state.snapshot(chess.record) as ChessRecord);
  } catch {
    /* not kept */
  }
  await checkAchievements();
}

export function newGameId(): string {
  return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function legalUci(fen: string): string[] {
  return new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}

export interface BotMoveOptions {
  /** The game so far (UCI), for the bot's favourite openings and its style. */
  played?: readonly string[];
  /** The position the game started from; openings are only played from the normal start. */
  startFen?: string;
  /** On a clock: the most the bot may think, in ms. */
  thinkMs?: number;
}

/** The bot's move in a position, with a short human-feeling pause. Never throws. */
export async function botMove(fen: string, botId: string, options: BotMoveOptions = {}): Promise<string | null> {
  const bot = botById(botId);
  const started = Date.now();
  let move: string | null = null;
  if (bot) {
    const legal = legalUci(fen);
    const ply = options.played?.length ?? 0;
    if (options.played && (options.startFen ?? START_FEN) === START_FEN) {
      const book = bookMove(bot, options.played);
      if (book && legal.includes(book)) move = book;
    }
    const bonus = (m: string) => styleBonus(fen, m, bot.style, ply);
    const s = botSearch(bot);
    try {
      if (move) {
        // Played from memory.
      } else if (s.kind === 'weak') {
        const r = await analyse(fen, { depth: s.depth, multipv: s.multipv });
        if (r) move = pickWeakMove(r.lines, legal, s, Math.random, bonus);
      } else {
        const movetime = options.thinkMs ? Math.min(s.movetime, options.thinkMs) : s.movetime;
        const multipv = bot.style === 'balanced' ? 1 : 3;
        const r = await analyse(fen, s.kind === 'elo' ? { movetime, elo: s.elo, multipv } : { movetime, multipv });
        if (r?.bestmove) move = multipv > 1 ? pickStyledMove(r.bestmove, r.lines, bot.elo, bonus) : r.bestmove;
      }
    } catch {
      move = null;
    }
    // Stockfish could not load (offline before its first download): the app's own engine plays.
    if (!move) move = (await think(fen, fallbackLevel(bot), 0)).move;
  }
  const pause = options.thinkMs ? Math.min(550 + Math.random() * 450, options.thinkMs * 0.6) : 550 + Math.random() * 450;
  const wait = pause - (Date.now() - started);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  return move;
}

/**
 * Whether the bot takes a draw offer: always when nobody can mate any more, never in the first
 * 15 moves, and otherwise only when it is not better.
 */
export async function botAcceptsDraw(fen: string, botId: string, botColor: 'w' | 'b', ply: number): Promise<boolean> {
  if (!canMate(fen, 'w') && !canMate(fen, 'b')) return true;
  if (ply < 30) return false;
  const bot = botById(botId);
  const r = await analyse(fen, { depth: 12 });
  const top = r?.lines[0];
  if (!top) return false;
  const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const score = lineScore(top) * (turn === botColor ? 1 : -1);
  return score <= ((bot?.elo ?? 1500) < 1000 ? 100 : 30);
}

/**
 * Saves a game that has just ended. A rated one moves the rating against the bots, and the game
 * and the new rating are written in one go: closing the app in between can't lose either.
 */
export async function saveFinishedGame(game: SavedGame): Promise<SavedGame> {
  const bot = botById(game.botId);
  if (!game.rated || !game.result || game.ratingChange !== undefined || !bot) {
    await saveGame(game);
    return game;
  }
  const pool = poolFor(game.time);
  const at = game.finishedAt ?? new Date().toISOString();
  const score = game.result === 'won' ? 1 : game.result === 'draw' ? 0.5 : 0;
  const { next, change } = applyResult(poolRating(chess.record, pool, new Date(at)), { id: bot.id, elo: bot.elo }, score, at);
  const rated: SavedGame = { ...game, ratingChange: change, ratingAfter: next.value, ratingPool: pool };
  chess.record.ratings = { ...(chess.record.ratings ?? {}), [pool]: next };
  const plain = $state.snapshot(rated) as SavedGame;
  const i = chess.games.findIndex((g) => g.id === plain.id);
  if (i >= 0) chess.games[i] = plain;
  else chess.games = [plain, ...chess.games];
  try {
    await storage.saveGameAndChess(plain, $state.snapshot(chess.record) as ChessRecord);
  } catch {
    /* not kept */
  }
  await checkAchievements();
  // Loaded on demand: the leaderboard store itself reads this one.
  void import('../leaderboard/leaderboard.svelte.ts').then((m) => m.reportChessGame(rated));
  return rated;
}

/** The engine's best move for a hint, or null. */
export async function bestMoveFor(fen: string): Promise<string | null> {
  const r = await analyse(fen, { depth: 14, movetime: 1500 });
  return r?.bestmove ?? (await think(fen, 5, 0)).move;
}

/** Positions of a game: index 0 is the start, index i the position after i moves. */
export function gameFens(game: Pick<SavedGame, 'startFen' | 'moves'>): string[] {
  const g = new Chess(game.startFen);
  const out = [g.fen()];
  for (const m of game.moves) {
    try {
      g.move({ from: m.slice(0, 2) as Square, to: m.slice(2, 4) as Square, promotion: m[4] });
    } catch {
      break;
    }
    out.push(g.fen());
  }
  return out;
}

/** Turns engine lines (side to move's view) into a stored verdict (White's view). */
export function toPositionEval(fen: string, lines: readonly EngineLine[]): PositionEval | null {
  const top = lines[0];
  if (!top) return null;
  const sign = fen.split(' ')[1] === 'b' ? -1 : 1;
  const e: PositionEval = { best: top.move, pv: top.pv.slice(0, 10) };
  if (top.mate !== undefined) e.mate = top.mate * sign;
  else e.cp = (top.cp ?? 0) * sign;
  const second = lines[1];
  if (second) e.second = second.mate !== undefined ? { move: second.move, mate: second.mate * sign } : { move: second.move, cp: (second.cp ?? 0) * sign };
  return e;
}

const running = new Set<string>();

/** True when every position of the game has a verdict. */
export function isReviewed(game: SavedGame): boolean {
  const total = game.moves.length + 1;
  return (game.evals?.length ?? 0) >= total && (game.evals ?? []).slice(0, total).every((e) => e !== null && e !== undefined);
}

/** The depth a stored verdict was searched to. Reviews from before the depth choice used 14. */
export function evalDepth(e: PositionEval | null | undefined): number {
  if (!e) return 0;
  return e.over ? Infinity : (e.depth ?? 14);
}

/** True when the game has been reviewed, but less deeply than `level` looks. */
export function needsDeeper(game: SavedGame, level: ReviewDepth): boolean {
  const total = game.moves.length + 1;
  return (game.evals ?? []).slice(0, total).some((e) => evalDepth(e) < REVIEW_LEVELS[level].depth);
}

/**
 * Analyses every position of a game that has no verdict yet, or a shallower one than the review
 * depth chosen in the settings, saving every few positions so a closed app picks up where it
 * stopped. The older verdict stays until the deeper one replaces it. Resolves when done, or false
 * when the engine is missing.
 */
export async function runReview(id: string): Promise<boolean> {
  if (running.has(id)) return true;
  const game = gameById(id);
  if (!game) return false;
  running.add(id);
  const fens = gameFens(game);
  const evals: (PositionEval | null)[] = Array.from({ length: fens.length }, (_, i) => game.evals?.[i] ?? null);
  const total = fens.length;
  // Read the setting each time: switching it during a review applies to the positions still to do.
  const level = () => REVIEW_LEVELS[chessPrefs.reviewDepth];
  const done = () => evals.filter((e) => evalDepth(e) >= level().depth).length;
  chess.analysing[id] = { done: done(), total, running: true };
  let ok = true;
  try {
    for (let i = 0; i < fens.length; i += 1) {
      const { depth, movetime } = level();
      if (evalDepth(evals[i]) >= depth) continue;
      const fen = fens[i] as string;
      const over = terminalEval(fen);
      if (over) evals[i] = over;
      else {
        const r = await analyse(fen, { depth, movetime, multipv: 2, background: true });
        if (!r) {
          ok = false;
          break;
        }
        const e = toPositionEval(fen, r.lines);
        // A crashed search gives no lines; keep what was there rather than lose the position.
        if (e) evals[i] = { ...e, depth };
      }
      chess.analysing[id] = { done: done(), total, running: true };
      if (i % 4 === 3 || i === fens.length - 1) {
        const current = gameById(id);
        if (!current) break;
        await saveGame({ ...current, evals: [...evals] });
      }
    }
    const current = gameById(id);
    if (current) await saveGame({ ...current, evals: [...evals] });
  } finally {
    running.delete(id);
    chess.analysing[id] = { done: done(), total, failed: !ok };
  }
  if (ok) await checkAchievements();
  return ok;
}

/** Saves puzzle progress (rated puzzles, Puzzle Rush, the daily puzzle). */
/** The record of Minesweeper, Sudoku and 2048 (empty until one is played). */
export function arcadeRecord(): ArcadeRecord {
  return chess.record.arcade ?? emptyArcade();
}

/** Saves it; a finished game or a new best also checks the achievements. */
export async function saveArcade(next: ArcadeRecord, check = false): Promise<void> {
  chess.record.arcade = next;
  try {
    await storage.saveChess($state.snapshot(chess.record) as ChessRecord);
  } catch {
    /* the next save tries again */
  }
  if (check) await checkAchievements();
}

export async function savePuzzles(next: PuzzleRecord): Promise<void> {
  chess.record.puzzles = next;
  try {
    await storage.saveChess($state.snapshot(chess.record) as ChessRecord);
  } catch {
    /* kept for this visit only */
  }
  await checkAchievements();
}
