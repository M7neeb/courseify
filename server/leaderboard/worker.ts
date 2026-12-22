// Cloudflare Worker behind Courseify's public leaderboard, with a D1 (SQLite) database.
// Players join with a name; the app keeps a random key and the server only its SHA-256, so nobody
// can post or change things under someone else's name. Only results the app counts (help off)
// are sent, and nothing about courses or notes is ever stored here.

import { ALL_CHESS, CHESS_SPEEDS, boardDef, isViewable, validValue, weekStart, type BoardKind } from '../../src/core/leaderboard/boards.ts';
import { bioProblem, nameProblem, tidyName } from '../../src/core/leaderboard/names.ts';

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface D1 {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown>;
}
export interface Env {
  DB: D1;
  /** Comma-separated extra origins, for a test copy of the app. */
  ORIGINS?: string;
}

const ORIGINS = ['https://m7neeb.github.io'];
/** Copies of the app being worked on may look, but not write: their players would end up on the real board. */
const READERS = ['http://localhost:5173', 'http://localhost:4173'];
// Players who never picked a colour get one of these, chosen by their id, so a board isn't one colour.
const COLORS = ['#2346b5', '#1f7a4d', '#a8551d', '#6a46a8', '#0f7480', '#b8322f', '#7a5c12', '#356a8a'];

export function colorFor(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length]!;
}
const MAX_BODY = 100_000;
const MAX_RESULTS = 100;
/** Results can't be dated before the leaderboard existed, or in the future. */
const EARLIEST = '2024-01-01T00:00:00.000Z';
const SLACK_MS = 10 * 60_000;

interface PlayerRow {
  id: string;
  name: string;
  tag: string;
  key_hash: string;
  bio: string;
  color: string;
  joined: string;
  seen: string;
  hidden: number;
  stats: string | null;
  achievements: string | null;
}

export interface BoardRow {
  rank: number;
  id: string;
  name: string;
  tag: string;
  color: string;
  value: number;
  at: string;
  /** Rating boards: the change since the week started (missing for a player new this week). */
  change?: number;
  /** The whole-chess board: which speed the rating is from. */
  speed?: string;
}

class Problem extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomId(length: number): string {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((b) => abc[b % abc.length]).join('');
}

function parseJson<T>(raw: string | null): T | undefined {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

/** Counts a request against a limit; throws once the limit is used up for this window. */
async function limit(db: D1, key: string, max: number, seconds: number, now: number): Promise<void> {
  const until = now + seconds * 1000;
  const row = await db
    .prepare(
      `INSERT INTO hits (key, n, until) VALUES (?1, 1, ?2)
       ON CONFLICT (key) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END
       RETURNING n`
    )
    .bind(key, until, now)
    .first<{ n: number }>();
  if ((row?.n ?? 0) > max) throw new Problem(429, 'slow_down');
  if (Math.random() < 0.02) await db.prepare('DELETE FROM hits WHERE until < ?1').bind(now).run();
}

async function signedIn(request: Request, db: D1): Promise<PlayerRow> {
  const auth = request.headers.get('Authorization') ?? '';
  const m = /^Bearer ([a-z0-9]{6,20})\.([A-Za-z0-9_-]{32,128})$/.exec(auth);
  if (!m) throw new Problem(401, 'not_signed_in');
  const player = await db.prepare('SELECT * FROM players WHERE id = ?1').bind(m[1]).first<PlayerRow>();
  if (!player || player.key_hash !== (await sha256(m[2]!))) throw new Problem(401, 'not_signed_in');
  return player;
}

async function body(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Problem(413, 'too_big');
  const data = parseJson<unknown>(text);
  if (!isObj(data)) throw new Problem(400, 'bad_request');
  return data;
}

function checkName(raw: unknown): string {
  if (typeof raw !== 'string') throw new Problem(400, 'name_short');
  const problem = nameProblem(raw);
  if (problem) throw new Problem(400, `name_${problem}`);
  return tidyName(raw);
}

function checkBio(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') throw new Problem(400, 'bad_request');
  const problem = bioProblem(raw);
  if (problem) throw new Problem(400, `bio_${problem}`);
  return raw.trim();
}

function checkColor(raw: unknown): string {
  if (typeof raw !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(raw)) throw new Problem(400, 'bad_request');
  return raw.toLowerCase();
}

/** A tag that nobody else with this name has. */
async function freeTag(db: D1, name: string, keep?: string, self = ''): Promise<string> {
  const taken = new Set(
    (await db.prepare('SELECT tag FROM players WHERE lower(name) = lower(?1) AND id != ?2').bind(name, self).all<{ tag: string }>()).results.map((r) => r.tag)
  );
  if (keep && !taken.has(keep)) return keep;
  for (let i = 0; i < 40; i++) {
    const tag = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 9000));
    if (!taken.has(tag)) return tag;
  }
  throw new Problem(409, 'name_full');
}

/** Stats and achievements from the app: small plain objects, kept as they are. */
function checkStats(raw: unknown): string | undefined {
  if (raw === undefined) return undefined;
  if (!isObj(raw)) throw new Problem(400, 'bad_request');
  for (const group of Object.values(raw)) {
    if (!isObj(group) || Object.values(group).some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < 0)) throw new Problem(400, 'bad_request');
  }
  const text = JSON.stringify(raw);
  if (text.length > 4000) throw new Problem(400, 'bad_request');
  return text;
}

function checkAchievements(raw: unknown): string | undefined {
  if (raw === undefined) return undefined;
  if (!isObj(raw)) throw new Problem(400, 'bad_request');
  const entries = Object.entries(raw);
  if (entries.length > 300 || entries.some(([k, v]) => !/^[\w-]{1,40}$/.test(k) || typeof v !== 'string' || Number.isNaN(Date.parse(v)))) {
    throw new Problem(400, 'bad_request');
  }
  return JSON.stringify(raw);
}

function checkDetail(raw: unknown): string | null | false {
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw)) return false;
  const entries = Object.entries(raw);
  if (entries.length > 8) return false;
  for (const [k, v] of entries) {
    if (!/^\w{1,20}$/.test(k)) return false;
    if (typeof v === 'string' ? v.length > 40 : typeof v !== 'number' || !Number.isFinite(v)) return false;
  }
  return JSON.stringify(raw);
}

function publicPlayer(p: PlayerRow) {
  return { id: p.id, name: p.name, tag: p.tag, bio: p.bio, color: p.color, joined: p.joined, seen: p.seen, hidden: p.hidden === 1 };
}

// ---------- boards ----------

interface Raw {
  player: string;
  value: number;
  at: string;
  board?: string;
}

function rank(rows: (Omit<BoardRow, 'rank'>)[], kind: BoardKind): BoardRow[] {
  const low = kind === 'low';
  rows.sort((a, b) => (a.value !== b.value ? (low ? a.value - b.value : b.value - a.value) : a.at < b.at ? -1 : a.at > b.at ? 1 : a.name.localeCompare(b.name)));
  let last: number | undefined;
  let place = 0;
  return rows.map((r, i) => {
    if (r.value !== last) place = i + 1;
    last = r.value;
    return { rank: place, ...r };
  });
}

const PLAYER_COLS = 'p.id AS pid, p.name, p.tag, p.color';

/** Every visible player's row on a board, best first. */
export async function boardRows(db: D1, board: string, period: 'week' | 'all', now: Date): Promise<BoardRow[]> {
  const ws = weekStart(now);
  const since = period === 'week' ? ws : '';
  type Joined = Raw & { pid: string; name: string; tag: string; color: string };
  const join = 'JOIN players p ON p.id = r.player AND p.hidden = 0';

  if (board === ALL_CHESS) {
    const speeds = CHESS_SPEEDS.map((s) => `chess.${s}`);
    const marks = speeds.map((_, i) => `?${i + 1}`).join(', ');
    const latest = (
      await db
        .prepare(`SELECT r.player, r.board, r.value, MAX(r.at) AS at, ${PLAYER_COLS} FROM results r ${join} WHERE r.board IN (${marks}) GROUP BY r.player, r.board`)
        .bind(...speeds)
        .all<Joined>()
    ).results.filter((r) => r.at >= since);
    const best = new Map<string, Joined>();
    for (const r of latest) {
      const old = best.get(r.player);
      if (!old || r.value > old.value) best.set(r.player, r);
    }
    return rank(
      [...best.values()].map((r) => ({ id: r.pid, name: r.name, tag: r.tag, color: r.color, value: r.value, at: r.at, speed: r.board!.slice(6) })),
      'rating'
    );
  }

  const def = boardDef(board);
  if (!def) return [];
  let rows: Joined[];
  if (def.kind === 'rating') {
    rows = (
      await db.prepare(`SELECT r.player, r.value, MAX(r.at) AS at, ${PLAYER_COLS} FROM results r ${join} WHERE r.board = ?1 GROUP BY r.player`).bind(board).all<Joined>()
    ).results.filter((r) => r.at >= since);
  } else {
    const pick = def.kind === 'high' ? 'MAX(r.value) AS value, r.at' : def.kind === 'low' ? 'MIN(r.value) AS value, r.at' : 'SUM(r.value) AS value, MAX(r.at) AS at';
    rows = (
      await db.prepare(`SELECT r.player, ${pick}, ${PLAYER_COLS} FROM results r ${join} WHERE r.board = ?1 AND r.at >= ?2 GROUP BY r.player`).bind(board, since).all<Joined>()
    ).results;
  }
  const before = new Map<string, number>();
  if (def.kind === 'rating') {
    const base = await db.prepare('SELECT player, value, MAX(at) AS at FROM results WHERE board = ?1 AND at < ?2 GROUP BY player').bind(board, ws).all<Raw>();
    for (const b of base.results) before.set(b.player, b.value);
  }
  return rank(
    rows.map((r) => {
      const base = before.get(r.player);
      return { id: r.pid, name: r.name, tag: r.tag, color: r.color, value: r.value, at: r.at, ...(base !== undefined ? { change: r.value - base } : {}) };
    }),
    def.kind
  );
}

async function profile(db: D1, id: string, now: Date) {
  const p = await db.prepare('SELECT * FROM players WHERE id = ?1 AND hidden = 0').bind(id).first<PlayerRow>();
  if (!p) throw new Problem(404, 'not_found');
  const ws = weekStart(now);
  const ratings: Record<string, { value: number; at: string; games: number; change?: number }> = {};
  const bests: Record<string, { value: number; at: string }> = {};
  const all = (await db.prepare('SELECT board, value, at FROM results WHERE player = ?1').bind(id).all<{ board: string; value: number; at: string }>()).results;
  const byBoard = new Map<string, { value: number; at: string }[]>();
  for (const r of all) byBoard.set(r.board, [...(byBoard.get(r.board) ?? []), r]);
  for (const [board, list] of byBoard) {
    const def = boardDef(board);
    if (!def) continue;
    list.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    if (def.kind === 'rating') {
      const last = list[list.length - 1]!;
      const base = list.filter((r) => r.at < ws).pop();
      // Seeded ratings carry no game, so the count is of results; close enough for a profile.
      ratings[board] = { value: last.value, at: last.at, games: list.length, ...(base ? { change: last.value - base.value } : {}) };
    } else if (def.kind === 'count') {
      bests[board] = { value: list.reduce((s, r) => s + r.value, 0), at: list[list.length - 1]!.at };
    } else {
      const best = list.reduce((a, b) => (def.kind === 'low' ? (b.value < a.value ? b : a) : b.value > a.value ? b : a));
      bests[board] = { value: best.value, at: best.at };
    }
  }
  const recent = (
    await db.prepare('SELECT board, value, at, detail FROM results WHERE player = ?1 AND detail IS NOT NULL ORDER BY at DESC LIMIT 20').bind(id).all<{ board: string; value: number; at: string; detail: string }>()
  ).results.map((r) => ({ board: r.board, value: r.value, at: r.at, detail: parseJson<Record<string, unknown>>(r.detail) ?? {} }));
  return {
    ...publicPlayer(p),
    stats: parseJson<Record<string, unknown>>(p.stats) ?? null,
    achievements: parseJson<Record<string, string>>(p.achievements) ?? {},
    ratings,
    bests,
    recent
  };
}

/** Moves everything from one player to another. A result both have (the same game, or the old bests sent on joining) stays once. */
export function mergePlayers(db: D1, to: string, from: string): D1Statement[] {
  const run = (sql: string) => db.prepare(sql).bind(to, from);
  return [
    // Won words are counted, and the number sent on joining already holds the ones from before.
    run(`DELETE FROM results WHERE player = ?2 AND board = 'five' AND id != 'seed-five' AND at < (SELECT joined FROM players WHERE id = ?1)
         AND EXISTS (SELECT 1 FROM results WHERE player = ?1 AND id = 'seed-five')`),
    run(`UPDATE results SET value = MAX(value, (SELECT o.value FROM results o WHERE o.player = ?2 AND o.id = 'seed-five'))
         WHERE player = ?1 AND id = 'seed-five' AND EXISTS (SELECT 1 FROM results o WHERE o.player = ?2 AND o.id = 'seed-five')`),
    // The newer rating and the better best of the two that share an id.
    run(`DELETE FROM results WHERE player = ?1 AND id LIKE 'seed-%' AND EXISTS (SELECT 1 FROM results o WHERE o.player = ?2 AND o.id = results.id AND (o.at > results.at
         OR (o.at = results.at AND ((o.board IN ('2048') OR o.board LIKE 'rush.%') AND o.value > results.value OR (o.board LIKE 'mines.%' OR o.board LIKE 'sudoku.%') AND o.value < results.value))))`),
    run('UPDATE OR IGNORE results SET player = ?1 WHERE player = ?2'),
    run('DELETE FROM results WHERE player = ?2 AND ?1 != ?2'),
    run('UPDATE players SET joined = MIN(joined, (SELECT joined FROM players WHERE id = ?2)) WHERE id = ?1'),
    run('DELETE FROM players WHERE id = ?2 AND ?1 != ?2')
  ];
}

// ---------- requests ----------

async function route(request: Request, env: Env, now: Date): Promise<unknown> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const db = env.DB;
  const method = request.method;
  const ms = now.getTime();

  if (method === 'GET' && path === '/health') return { ok: true };

  if (method === 'GET' && path.startsWith('/boards/')) {
    const board = decodeURIComponent(path.slice(8));
    if (!isViewable(board)) throw new Problem(404, 'not_found');
    const period = url.searchParams.get('period') === 'week' ? 'week' : 'all';
    const max = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));
    const rows = await boardRows(db, board, period, now);
    const me = url.searchParams.get('me');
    const mine = me ? rows.find((r) => r.id === me) : undefined;
    return { board, period, week: weekStart(now), total: rows.length, entries: rows.slice(0, max), ...(mine ? { me: mine } : {}) };
  }

  if (method === 'GET' && path.startsWith('/players/')) return profile(db, decodeURIComponent(path.slice(9)), now);

  if (method === 'GET' && path === '/recent') {
    const max = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 30));
    const rows = await db
      .prepare(`SELECT r.board, r.value, r.at, r.detail, ${PLAYER_COLS} FROM results r JOIN players p ON p.id = r.player AND p.hidden = 0 WHERE r.detail IS NOT NULL ORDER BY r.at DESC LIMIT ?1`)
      .bind(max)
      .all<{ board: string; value: number; at: string; detail: string; pid: string; name: string; tag: string; color: string }>();
    return {
      entries: rows.results.map((r) => ({
        player: { id: r.pid, name: r.name, tag: r.tag, color: r.color },
        board: r.board,
        value: r.value,
        at: r.at,
        detail: parseJson<Record<string, unknown>>(r.detail) ?? {}
      }))
    };
  }

  if (method === 'POST' && path === '/players') {
    const ip = request.headers.get('CF-Connecting-IP') ?? 'none';
    await limit(db, 'join:' + (await sha256('courseify:' + ip)).slice(0, 24), 5, 3600, ms);
    const data = await body(request);
    if (typeof data.key !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/.test(data.key)) throw new Problem(400, 'bad_request');
    const name = checkName(data.name);
    const bio = checkBio(data.bio);
    const id = randomId(12);
    const color = data.color === undefined ? colorFor(id) : checkColor(data.color);
    const tag = await freeTag(db, name);
    const at = now.toISOString();
    await db
      .prepare('INSERT INTO players (id, name, tag, key_hash, bio, color, joined, seen, hidden) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, 0)')
      .bind(id, name, tag, await sha256(data.key), bio, color, at)
      .run();
    return { id, name, tag, bio, color, joined: at, seen: at, hidden: false };
  }

  if (path === '/me' && (method === 'PATCH' || method === 'DELETE')) {
    const player = await signedIn(request, db);
    await limit(db, 'w:' + player.id, 60, 60, ms);
    if (method === 'DELETE') {
      await db.batch([db.prepare('DELETE FROM results WHERE player = ?1').bind(player.id), db.prepare('DELETE FROM players WHERE id = ?1').bind(player.id)]);
      return { deleted: true };
    }
    const data = await body(request);
    const next = { ...player };
    if (data.name !== undefined) {
      const name = checkName(data.name);
      if (name !== player.name) {
        next.tag = await freeTag(db, name, player.tag, player.id);
        next.name = name;
      }
    }
    if (data.bio !== undefined) next.bio = checkBio(data.bio);
    if (data.color !== undefined) next.color = checkColor(data.color);
    if (data.hidden !== undefined) {
      if (typeof data.hidden !== 'boolean') throw new Problem(400, 'bad_request');
      next.hidden = data.hidden ? 1 : 0;
    }
    const stats = checkStats(data.stats);
    if (stats !== undefined) next.stats = stats;
    const achievements = checkAchievements(data.achievements);
    if (achievements !== undefined) next.achievements = achievements;
    next.seen = now.toISOString();
    await db
      .prepare('UPDATE players SET name = ?2, tag = ?3, bio = ?4, color = ?5, hidden = ?6, stats = ?7, achievements = ?8, seen = ?9 WHERE id = ?1')
      .bind(player.id, next.name, next.tag, next.bio, next.color, next.hidden, next.stats, next.achievements, next.seen)
      .run();
    return publicPlayer(next);
  }

  // Someone who joined on two devices: the results of the other account come over, and it goes.
  if (method === 'POST' && path === '/me/merge') {
    const player = await signedIn(request, db);
    await limit(db, 'w:' + player.id, 60, 60, ms);
    const data = await body(request);
    if (typeof data.id !== 'string' || typeof data.key !== 'string' || data.id === player.id) throw new Problem(400, 'bad_request');
    const other = await db.prepare('SELECT * FROM players WHERE id = ?1').bind(data.id).first<PlayerRow>();
    // Another device was quicker, or that account was left.
    if (!other) return { merged: false };
    if (other.key_hash !== (await sha256(data.key))) throw new Problem(403, 'wrong_key');
    await db.batch(mergePlayers(db, player.id, other.id));
    return { merged: true };
  }

  if (method === 'POST' && path === '/results') {
    const player = await signedIn(request, db);
    await limit(db, 'w:' + player.id, 60, 60, ms);
    const data = await body(request);
    if (!Array.isArray(data.results) || data.results.length > MAX_RESULTS) throw new Problem(400, 'bad_request');
    const latest = new Date(ms + SLACK_MS).toISOString();
    const saved: string[] = [];
    const refused: string[] = [];
    const inserts: D1Statement[] = [];
    for (const raw of data.results as unknown[]) {
      if (!isObj(raw) || typeof raw.id !== 'string' || !/^[\w.-]{1,60}$/.test(raw.id)) continue;
      const def = typeof raw.board === 'string' ? boardDef(raw.board) : undefined;
      const at = typeof raw.at === 'string' && !Number.isNaN(Date.parse(raw.at)) ? new Date(raw.at).toISOString() : '';
      const detail = checkDetail(raw.detail);
      if (!def || !validValue(def, raw.value) || !at || at < EARLIEST || at > latest || detail === false) {
        refused.push(raw.id);
        continue;
      }
      saved.push(raw.id);
      inserts.push(
        db.prepare('INSERT OR IGNORE INTO results (id, player, board, value, at, detail) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(raw.id, player.id, def.id, raw.value, at, detail)
      );
    }
    inserts.push(db.prepare('UPDATE players SET seen = ?2 WHERE id = ?1').bind(player.id, now.toISOString()));
    await db.batch(inserts);
    return { saved, refused };
  }

  throw new Problem(404, 'not_found');
}

export async function handle(request: Request, env: Env, now: Date = new Date()): Promise<Response> {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = [...ORIGINS, ...(env.ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean)];
  const mayWrite = allowed.includes(origin);
  const cors: Record<string, string> = mayWrite || READERS.includes(origin)
    ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin'
      }
    : { Vary: 'Origin' };
  const reply = (status: number, data: unknown) =>
    new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  // Writes only from the app's own pages; reading is open.
  if (request.method !== 'GET' && !mayWrite) return reply(403, { error: 'forbidden' });
  try {
    return reply(200, await route(request, env, now));
  } catch (e) {
    if (e instanceof Problem) return reply(e.status, { error: e.code });
    return reply(500, { error: 'server_error' });
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env);
  }
};
