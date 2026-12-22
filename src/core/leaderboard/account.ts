// Whether this person is on the public leaderboard, and the key that proves it is them. Kept in the
// chess record so it travels with backups and Drive sync: the PC and the phone are the same player.

export interface LbAccount {
  /** Joined, or said no (then they are not asked again; they can still join from their profile). */
  choice: 'joined' | 'declined';
  /** When the choice (or the name) last changed; the newer one wins in a sync. */
  at: string;
  id?: string;
  key?: string;
  name?: string;
  tag?: string;
  /** Joined, but kept off the boards for now. */
  hidden?: boolean;
  /** Accounts this person also made, on a device that had not synced yet. The server moves their results here. */
  old?: OldAccount[];
  /** Accounts this person left: they stay left, whatever another device still remembers. */
  left?: string[];
}

export interface OldAccount {
  id: string;
  key: string;
}

const ID = /^[a-z0-9]{6,20}$/;
const KEY = /^[A-Za-z0-9_-]{32,128}$/;
const KEEP = 20;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, re: RegExp): string | undefined => (typeof v === 'string' && re.test(v) ? v : undefined);

export function readAccount(raw: unknown): LbAccount | undefined {
  if (!isObj(raw) || (raw.choice !== 'joined' && raw.choice !== 'declined') || typeof raw.at !== 'string' || Number.isNaN(Date.parse(raw.at))) return undefined;
  const old = (Array.isArray(raw.old) ? raw.old : []).filter((o): o is OldAccount => isObj(o) && !!str(o.id, ID) && !!str(o.key, KEY)).map((o) => ({ id: o.id, key: o.key }));
  const left = (Array.isArray(raw.left) ? raw.left : []).filter((x): x is string => !!str(x, ID));
  const more = { ...(old.length > 0 ? { old } : {}), ...(left.length > 0 ? { left } : {}) };
  if (raw.choice === 'declined') return { choice: 'declined', at: raw.at, ...more };
  const id = str(raw.id, ID);
  const key = str(raw.key, KEY);
  const name = typeof raw.name === 'string' && raw.name.length <= 40 ? raw.name : undefined;
  const tag = str(raw.tag, /^\d{4}$/);
  if (!id || !key || !name || !tag) return undefined;
  return { choice: 'joined', at: raw.at, id, key, name, tag, ...(raw.hidden === true ? { hidden: true } : {}), ...more };
}

export function mergeAccount(a: LbAccount | undefined, b: LbAccount | undefined): LbAccount | undefined {
  if (!a || !b) return a ?? b;
  const left = [...new Set([...(a.left ?? []), ...(b.left ?? [])])].sort().slice(-KEEP);
  const [newer, older] = b.at > a.at ? [b, a] : [a, b];
  // "Not now" on one device says nothing about the account made on another. Only leaving ends one.
  const joined = [newer, older].filter((x) => x.choice === 'joined' && !left.includes(x.id!));
  const kept = joined[0] ?? [newer, older].find((x) => x.choice === 'declined') ?? newer;
  const others = [...(a.old ?? []), ...(b.old ?? []), ...joined.slice(1).map((x) => ({ id: x.id!, key: x.key! }))];
  const old = [...new Map(others.map((o) => [o.id, o])).values()].filter((o) => o.id !== kept.id && !left.includes(o.id)).sort((x, y) => (x.id < y.id ? -1 : 1)).slice(-KEEP);
  const { old: _old, left: _left, ...rest } = kept;
  return { ...rest, ...(old.length > 0 ? { old } : {}), ...(left.length > 0 ? { left } : {}) };
}

/** A random key, made once on the device that joins. */
export function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A restored backup keeps the newer leaderboard choice, so an old backup can't undo joining. */
export function keepAccount<T extends { leaderboard?: LbAccount }>(incoming: T, current: { leaderboard?: LbAccount } | undefined): T {
  const merged = mergeAccount(readAccount(incoming.leaderboard), readAccount(current?.leaderboard));
  const out = { ...incoming };
  if (merged) out.leaderboard = merged;
  else delete out.leaderboard;
  return out;
}
