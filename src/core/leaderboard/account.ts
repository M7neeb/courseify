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
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, re: RegExp): string | undefined => (typeof v === 'string' && re.test(v) ? v : undefined);

export function readAccount(raw: unknown): LbAccount | undefined {
  if (!isObj(raw) || (raw.choice !== 'joined' && raw.choice !== 'declined') || typeof raw.at !== 'string' || Number.isNaN(Date.parse(raw.at))) return undefined;
  if (raw.choice === 'declined') return { choice: 'declined', at: raw.at };
  const id = str(raw.id, /^[a-z0-9]{6,20}$/);
  const key = str(raw.key, /^[A-Za-z0-9_-]{32,128}$/);
  const name = typeof raw.name === 'string' && raw.name.length <= 40 ? raw.name : undefined;
  const tag = str(raw.tag, /^\d{4}$/);
  if (!id || !key || !name || !tag) return undefined;
  return { choice: 'joined', at: raw.at, id, key, name, tag, ...(raw.hidden === true ? { hidden: true } : {}) };
}

export function mergeAccount(a: LbAccount | undefined, b: LbAccount | undefined): LbAccount | undefined {
  if (!a || !b) return a ?? b;
  return b.at > a.at ? b : a;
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
