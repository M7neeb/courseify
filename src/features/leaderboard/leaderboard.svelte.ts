// The public leaderboard on this device: joining and leaving, the results waiting to be sent, and
// reading boards and profiles from the server. Results are kept from the first finished game on, so
// the game that made someone join still counts once they do.

import { defaultSettings } from '../../core/settings.ts';
import { storage } from '../../core/storage.ts';
import { app } from '../../core/state.svelte.ts';
import { botById } from '../../core/bots.ts';
import type { ChessRecord } from '../../core/types.ts';
import { sync, syncNow } from '../../ui/sync/sync.svelte.ts';
import { SYNCED_EVENT } from '../../core/syncMerge.ts';
import { chess, loadChess } from '../play/chessStore.svelte.ts';
import { newKey, type LbAccount } from '../../core/leaderboard/account.ts';
import { chessResult, enqueue, publicStats, resultId, seedResults, sent, type Detail, type LbResult } from '../../core/leaderboard/queue.ts';
import type { BoardRow } from '../../../server/leaderboard/worker.ts';

export type { BoardRow };

export const LB_URL = 'https://courseify-leaderboard.muneebmussawer.workers.dev';

interface Saved {
  results: LbResult[];
  /** The profile as last sent, so it is only sent again when something changed. */
  profile?: string;
  /** Accounts whose results the server has already moved. */
  merged?: string[];
}

export const lb = $state({
  loaded: false,
  queue: [] as LbResult[],
  /** Show the "join the leaderboard?" sheet. */
  ask: false,
  sending: false,
  /** The server said this device's key is not valid any more. */
  signedOut: false,
  /** Goes up each time results reach the server, so open boards can load again. */
  sent: 0
});

let profileSent: string | undefined;
let merged: string[] = [];

export function account(): LbAccount | undefined {
  return chess.record.leaderboard;
}

export const isJoined = (): boolean => account()?.choice === 'joined';

export class LbError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

async function api<T>(path: string, init: RequestInit = {}, auth = false): Promise<T> {
  const headers: Record<string, string> = {
    ...(init.body ? { 'Content-Type': 'application/json' } : {})
  };
  const a = account();
  if (auth && a?.id && a.key) headers.Authorization = `Bearer ${a.id}.${a.key}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  let res: Response;
  try {
    res = await fetch(LB_URL + path, { ...init, headers, signal: ctrl.signal });
  } catch {
    throw new LbError('offline');
  } finally {
    clearTimeout(timer);
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new LbError(data.error ?? 'server_error');
  return data as T;
}

async function saveQueue(): Promise<void> {
  try {
    await storage.saveRecord('lbQueue', {
      results: $state.snapshot(lb.queue),
      ...(profileSent ? { profile: profileSent } : {}),
      ...(merged.length > 0 ? { merged } : {})
    } satisfies Saved);
  } catch {
    /* kept in memory until the next save */
  }
}

async function saveAccount(next: LbAccount): Promise<void> {
  chess.record.leaderboard = next;
  try {
    await storage.saveChess($state.snapshot(chess.record) as ChessRecord);
  } catch {
    /* kept for this visit */
  }
}

let loading: Promise<void> | null = null;

export function loadLeaderboard(): Promise<void> {
  loading ??= (async () => {
    await loadChess();
    try {
      const saved = await storage.getRecord<Saved>('lbQueue');
      lb.queue = Array.isArray(saved?.results) ? saved.results : [];
      profileSent = saved?.profile;
      merged = Array.isArray(saved?.merged) ? saved.merged : [];
    } catch {
      lb.queue = [];
    }
    lb.loaded = true;
    soon(0);
  })();
  return loading;
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Sends the queue a moment from now (several results close together go in one request). */
function soon(ms = 1500): void {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), ms);
}

if (typeof window !== 'undefined') {
  // A sync may have brought the account from another device, or a second one to move over.
  window.addEventListener(SYNCED_EVENT, () => {
    const before = account()?.id;
    void loadChess().then(() => {
      if (account()?.id !== before) {
        lb.signedOut = false;
        profileSent = undefined;
      }
      if (isJoined()) lb.ask = false;
      soon();
    });
  });
  window.addEventListener('online', () => soon(0));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') soon(0);
  });
}

/** A result from a finished game. Kept on the device; sent once the player is on the leaderboard. */
export async function report(board: string, value: number, detail?: Detail, at = new Date().toISOString(), id = resultId()): Promise<void> {
  await loadLeaderboard();
  const before = lb.queue.length;
  lb.queue = enqueue(lb.queue, { id, board, value, at, ...(detail ? { detail } : {}) }, isJoined());
  if (lb.queue.length === before && !lb.queue.some((q) => q.id === id)) return;
  await saveQueue();
  if (!isJoined() && !account()) await lookInDrive();
  if (isJoined()) soon();
  else if (!account()) lb.ask = true;
}

/** Someone who joined on another device is the same player here: look before asking or making a new one. */
async function lookInDrive(): Promise<void> {
  if (!sync.account.connected || sync.account.needsSignIn) return;
  await syncNow({ reason: 'hide', force: true });
  await loadChess();
}

/** A rated game against a bot. */
export async function reportChessGame(game: Parameters<typeof chessResult>[0]): Promise<void> {
  const bot = botById(game.botId);
  const r = bot ? chessResult(game, bot.name, bot.elo) : null;
  if (r) await report(r.board, r.value, r.detail, r.at, r.id);
}

/** The profile colour, only when the player picked one; otherwise the server gives each player its own. */
function chosenColor(): string | undefined {
  const c = app.settings.profileColor;
  return /^#[0-9a-fA-F]{6}$/.test(c) && c.toLowerCase() !== defaultSettings().profileColor ? c : undefined;
}

function profileNow(): string {
  return JSON.stringify({
    stats: publicStats(chess.record, chess.games),
    achievements: chess.record.achievements ?? {},
    bio: (app.settings.bio ?? '').trim().slice(0, 160),
    color: chosenColor()
  });
}

let flushing: Promise<void> | null = null;

/** Sends what is waiting. Never throws: anything not sent stays queued for the next try. */
export function flush(): Promise<void> {
  // The reset goes in .finally(): inside the async body it could run before the assignment when
  // there is nothing to send, and the stale promise would then block every later send.
  flushing ??= send().finally(() => (flushing = null));
  return flushing;
}

async function send(): Promise<void> {
  try {
    if (!lb.loaded || !isJoined() || lb.signedOut) return;
    lb.sending = true;
    await moveOld();
    while (lb.queue.length > 0) {
      const batch = lb.queue.slice(0, 100);
      const r = await api<{ saved: string[]; refused: string[] }>('/results', { method: 'POST', body: JSON.stringify({ results: batch }) }, true);
      lb.queue = sent(lb.queue, [...r.saved, ...r.refused]);
      await saveQueue();
      if (r.saved.length > 0) lb.sent++;
    }
    const profile = profileNow();
    if (profile !== profileSent) {
      const body = JSON.parse(profile) as Record<string, unknown>;
      try {
        await api('/me', { method: 'PATCH', body: JSON.stringify(body) }, true);
      } catch (e) {
        // A bio the filter refuses must not stop the stats from going.
        if (!(e instanceof LbError) || !e.code.startsWith('bio_')) throw e;
        await api('/me', { method: 'PATCH', body: JSON.stringify({ ...body, bio: '' }) }, true);
      }
      profileSent = profile;
      await saveQueue();
    }
  } catch (e) {
    if (e instanceof LbError && e.code === 'not_signed_in') lb.signedOut = true;
    else soon(60_000);
  } finally {
    lb.sending = false;
  }
}

/** Brings the results of accounts made by mistake on other devices to this one. */
async function moveOld(): Promise<void> {
  for (const old of account()?.old ?? []) {
    if (merged.includes(old.id)) continue;
    try {
      const r = await api<{ merged: boolean }>('/me/merge', { method: 'POST', body: JSON.stringify({ id: old.id, key: old.key }) }, true);
      if (r.merged) lb.sent++;
    } catch (e) {
      if (!(e instanceof LbError) || e.code !== 'wrong_key') throw e;
    }
    merged = [...merged, old.id];
    await saveQueue();
  }
}

/** Joins with a name. Brings the ratings and bests already kept on this device along. */
export async function join(name: string): Promise<void> {
  await loadLeaderboard();
  await lookInDrive();
  if (isJoined()) {
    lb.ask = false;
    await flush();
    return;
  }
  const before = account();
  const key = newKey();
  const me = await api<{ id: string; name: string; tag: string }>('/players', {
    method: 'POST',
    body: JSON.stringify({
      name,
      key,
      color: chosenColor()
    })
  });
  await saveAccount({
    choice: 'joined',
    at: new Date().toISOString(),
    id: me.id,
    key,
    name: me.name,
    tag: me.tag,
    ...(before?.left ? { left: before.left } : {})
  });
  lb.signedOut = false;
  lb.ask = false;
  void syncNow({ reason: 'hide' });
  profileSent = undefined;
  for (const r of seedResults(chess.record, chess.games, (id) => botById(id))) lb.queue = enqueue(lb.queue, r, true);
  await saveQueue();
  await flush();
}

export async function decline(): Promise<void> {
  lb.ask = false;
  if (!account()) await saveAccount({ choice: 'declined', at: new Date().toISOString() });
}

/** Leaves: everything on the server is deleted. Results on the device stay, for joining again. */
export async function leave(): Promise<void> {
  // Accounts still waiting to be moved here have to go too.
  await moveOld();
  await api('/me', { method: 'DELETE' }, true).catch((e: unknown) => {
    // Already gone on the server (left on the other device): just forget it here too.
    if (!(e instanceof LbError && e.code === 'not_signed_in')) throw e;
  });
  const a = account();
  await saveAccount({ choice: 'declined', at: new Date().toISOString(), left: [...(a?.left ?? []), ...(a?.id ? [a.id] : []), ...(a?.old ?? []).map((o) => o.id)].slice(-20) });
  lb.signedOut = false;
  profileSent = undefined;
  await saveQueue();
}

export async function rename(name: string): Promise<void> {
  const a = account();
  if (!a || a.choice !== 'joined') return;
  const me = await api<{ name: string; tag: string }>('/me', { method: 'PATCH', body: JSON.stringify({ name }) }, true);
  await saveAccount({
    ...a,
    name: me.name,
    tag: me.tag,
    at: new Date().toISOString()
  });
}

export async function setHidden(hidden: boolean): Promise<void> {
  const a = account();
  if (!a || a.choice !== 'joined') return;
  await api('/me', { method: 'PATCH', body: JSON.stringify({ hidden }) }, true);
  await saveAccount({
    ...a,
    at: new Date().toISOString(),
    ...(hidden ? { hidden: true } : { hidden: false })
  });
}

// ---------- reading ----------

export interface BoardPage {
  board: string;
  period: 'week' | 'all';
  week: string;
  total: number;
  entries: BoardRow[];
  me?: BoardRow;
}

export function fetchBoard(board: string, period: 'week' | 'all'): Promise<BoardPage> {
  const a = account();
  const me = a?.choice === 'joined' && a.id ? `&me=${a.id}` : '';
  return api<BoardPage>(`/boards/${encodeURIComponent(board)}?period=${period}&limit=100${me}`);
}

export interface Profile {
  id: string;
  name: string;
  tag: string;
  bio: string;
  color: string;
  joined: string;
  seen: string;
  stats: Partial<ReturnType<typeof publicStats>> | null;
  achievements: Record<string, string>;
  ratings: Record<string, { value: number; at: string; games: number; change?: number }>;
  bests: Record<string, { value: number; at: string }>;
  recent: { board: string; value: number; at: string; detail: Detail }[];
}

export function fetchProfile(id: string): Promise<Profile> {
  return api<Profile>(`/players/${encodeURIComponent(id)}`);
}

export interface FeedEntry {
  player: { id: string; name: string; tag: string; color: string };
  board: string;
  value: number;
  at: string;
  detail: Detail;
}

export function fetchRecent(): Promise<{ entries: FeedEntry[] }> {
  return api<{ entries: FeedEntry[] }>('/recent?limit=30');
}
