// Pages of the learner's notebooks, one notebook per school subject. A page is a list of blocks
// (heading, text, list, term, key point, formula, table, photo), so that it can be edited without any
// signs, quizzed, turned into cards, and joined block by block when two devices wrote on it.

import { byId, dated, isTime, type Dated } from './listRecords.ts';
import { isPhotoId } from './photos.ts';
import { subjectKey } from './subjects.ts';
import type { NoteBlock, NotePage } from './types.ts';
export type { NoteBlock, NotePage } from './types.ts';

export const BLOCK_KINDS = ['p', 'h', 'li', 'nr', 'term', 'key', 'formula', 'table', 'photo'] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

const MAX_BLOCKS = 600;
const MAX_TEXT = 6000;

let count = 0;
/** Short, and different even for blocks made in the same moment. */
export const newBlock = (kind: BlockKind = 'p', text = '', now: Date = new Date(), more: Partial<NoteBlock> = {}): NoteBlock => ({
  id: `${now.getTime().toString(36)}${(count++ % 1296).toString(36).padStart(2, '0')}${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`,
  kind,
  text,
  at: now.getTime(),
  ...more
});

export const newPage = (page: Pick<NotePage, 'subject'> & Partial<Pick<NotePage, 'title' | 'test' | 'blocks'>>, now: Date = new Date()): NotePage => ({
  subject: page.subject.trim(),
  title: page.title ?? '',
  blocks: page.blocks ?? [newBlock('p', '', now)],
  ...(page.test ? { test: page.test } : {}),
  ...dated(now)
});

export const isBlank = (b: NoteBlock): boolean => !b.text.trim() && !b.more?.trim() && !b.photo;
export const isEmptyPage = (p: Pick<NotePage, 'title' | 'blocks'>): boolean => !p.title.trim() && p.blocks.every(isBlank);

/** The page with new content. Blocks that changed are dated, blocks that are gone are remembered. */
export function writePage(page: NotePage, next: { title?: string; subject?: string; test?: string | null; blocks?: readonly NoteBlock[] }, now: Date = new Date()): NotePage {
  // A clock that was set back must not make a change look older than what it changes.
  const last = Math.max(Date.parse(page.changedAt), ...page.blocks.map((b) => b.at));
  const at = Math.max(now.getTime(), last + 1);
  const old = new Map(page.blocks.map((b) => [b.id, b]));
  const blocks = (next.blocks ?? page.blocks).map((b) => {
    const was = old.get(b.id);
    return was && was.kind === b.kind && was.text === b.text && was.more === b.more && was.photo === b.photo ? was : { ...b, at };
  });
  const kept = new Set(blocks.map((b) => b.id));
  const cut = Object.fromEntries([...Object.entries(page.cut ?? {}).filter(([id]) => !kept.has(id)), ...page.blocks.filter((b) => !kept.has(b.id)).map((b) => [b.id, at] as const)].slice(-300));
  const test = next.test === undefined ? page.test : (next.test ?? undefined);
  return {
    id: page.id,
    subject: next.subject?.trim() || page.subject,
    title: next.title ?? page.title,
    blocks,
    ...(Object.keys(cut).length > 0 ? { cut } : {}),
    ...(test ? { test } : {}),
    createdAt: page.createdAt,
    changedAt: new Date(at).toISOString()
  };
}

function readBlock(raw: unknown): NoteBlock | null {
  const b = raw as Partial<NoteBlock> | null;
  if (!b || typeof b.id !== 'string' || !b.id || typeof b.text !== 'string' || !(BLOCK_KINDS as readonly unknown[]).includes(b.kind)) return null;
  if (b.kind === 'photo' && !isPhotoId(b.photo)) return null;
  return {
    id: b.id,
    kind: b.kind!,
    text: b.text.slice(0, MAX_TEXT),
    ...(b.kind === 'term' ? { more: typeof b.more === 'string' ? b.more.slice(0, MAX_TEXT) : '' } : {}),
    ...(b.kind === 'photo' ? { photo: b.photo! } : {}),
    at: typeof b.at === 'number' && Number.isFinite(b.at) ? b.at : 0
  };
}

export function readPages(raw: unknown): NotePage[] {
  const out = new Map<string, NotePage>();
  for (const p of Array.isArray(raw) ? (raw as (Partial<NotePage> | null)[]) : []) {
    if (!p || typeof p.id !== 'string' || typeof p.subject !== 'string' || typeof p.title !== 'string' || !Array.isArray(p.blocks)) continue;
    if (!isTime(p.createdAt) || !isTime(p.changedAt)) continue;
    const seen = new Set<string>();
    const blocks = p.blocks.flatMap((x) => readBlock(x) ?? []).filter((b) => !seen.has(b.id) && seen.add(b.id)).slice(0, MAX_BLOCKS);
    const cut = Object.fromEntries(Object.entries(typeof p.cut === 'object' && p.cut !== null ? p.cut : {}).filter((e): e is [string, number] => typeof e[1] === 'number' && !seen.has(e[0])).slice(-300));
    out.set(p.id, { id: p.id, subject: p.subject.slice(0, 60), title: p.title.slice(0, 160), blocks, ...(Object.keys(cut).length > 0 ? { cut } : {}), ...(typeof p.test === 'string' && p.test ? { test: p.test } : {}), createdAt: p.createdAt, changedAt: p.changedAt });
  }
  return byId([...out.values()]);
}

// ---------- two devices ----------

const text = (x: unknown) => JSON.stringify(x);
const newerOf = <T>(a: T, b: T, at: (x: T) => string | number): [T, T] => (at(a) > at(b) || (at(a) === at(b) && text(a) >= text(b)) ? [a, b] : [b, a]);

/** Both versions of one page as one: every block in its newer state, in the order of the newer page. */
export function joinPage(a: NotePage, b: NotePage): NotePage {
  const [lead, other] = newerOf(a, b, (p) => p.changedAt);
  const cut: Record<string, number> = { ...other.cut };
  for (const [id, at] of Object.entries(lead.cut ?? {})) cut[id] = Math.max(at, cut[id] ?? 0);
  const theirs = new Map(other.blocks.map((x) => [x.id, x]));
  const blocks = lead.blocks.map((x) => (theirs.has(x.id) ? newerOf(x, theirs.get(x.id)!, (y) => y.at)[0] : x));
  // What only the other one has goes behind the block it follows there.
  const have = new Set(blocks.map((x) => x.id));
  other.blocks.forEach((x, i) => {
    if (have.has(x.id)) return;
    const before = other.blocks.slice(0, i).reverse().find((y) => have.has(y.id));
    blocks.splice(before ? blocks.findIndex((y) => y.id === before.id) + 1 : 0, 0, x);
    have.add(x.id);
  });
  const left = blocks.filter((x) => (cut[x.id] ?? 0) < x.at || cut[x.id] === undefined);
  const still = new Set(left.map((x) => x.id));
  const gone = Object.fromEntries(Object.entries(cut).filter(([id]) => !still.has(id)).sort(([p], [q]) => (p < q ? -1 : 1)).slice(-300));
  const { cut: _cut, ...rest } = lead;
  return { ...rest, blocks: left, ...(Object.keys(gone).length > 0 ? { cut: gone } : {}) };
}

export function mergePages(mine: readonly NotePage[], theirs: readonly NotePage[], tombstones: Record<string, string>): NotePage[] {
  const out = new Map(mine.map((x) => [x.id, x]));
  for (const other of theirs) {
    const own = out.get(other.id);
    out.set(other.id, own ? joinPage(own, other) : other);
  }
  return byId([...out.values()].filter((x) => (tombstones[`page:${x.id}`] ?? '') < x.changedAt));
}

// ---------- reading pages ----------

export const photosOf = (p: NotePage): string[] => p.blocks.flatMap((b) => (b.photo ? [b.photo] : []));

const MARK: Partial<Record<BlockKind, string>> = { h: '## ', li: '- ', key: '> ' };
/** A page as plain text, for the search, the clipboard and the side chat. */
export function pageText(p: Pick<NotePage, 'title' | 'blocks'>): string {
  let n = 0;
  const lines = p.blocks.map((b) => {
    n = b.kind === 'nr' ? n + 1 : 0;
    if (b.kind === 'photo') return b.text.trim() ? `[${b.text.trim()}]` : '';
    if (b.kind === 'term') return `${b.text.trim()}: ${b.more?.trim() ?? ''}`;
    return `${b.kind === 'nr' ? `${n}. ` : (MARK[b.kind] ?? '')}${b.text.trim()}`;
  });
  return [p.title.trim() ? `# ${p.title.trim()}` : '', ...lines].filter((x) => x.trim()).join('\n');
}

/** What can be asked: terms, and formulas written as "U = R * I". */
export const termsOf = (p: Pick<NotePage, 'blocks'>): { front: string; back: string }[] =>
  p.blocks.filter((b) => b.kind === 'term' && b.text.trim() && b.more?.trim()).map((b) => ({ front: b.text.trim(), back: b.more!.trim() }));

export interface Notebook {
  key: string;
  subject: string;
  pages: NotePage[];
}

/** Pages by subject, the notebook written in last first, and its newest page first. */
export function notebooks(pages: readonly NotePage[]): Notebook[] {
  const out = new Map<string, Notebook>();
  for (const p of [...pages].sort((a, b) => b.changedAt.localeCompare(a.changedAt))) {
    const key = subjectKey(p.subject);
    const book = out.get(key) ?? { key, subject: p.subject, pages: [] };
    book.pages.push(p);
    out.set(key, book);
  }
  return [...out.values()];
}

/** Pages that hold every word, the ones with it in the title first. */
export function searchPages(pages: readonly NotePage[], query: string): NotePage[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const has = (s: string) => { const low = s.toLocaleLowerCase(); return words.every((w) => low.includes(w)); };
  return pages.filter((p) => has(`${p.subject}\n${pageText(p)}`)).sort((a, b) => Number(has(b.title)) - Number(has(a.title)) || b.changedAt.localeCompare(a.changedAt));
}

// ---------- typing ----------

/** "# ", "- ", "1. " and "> " at the start of a line make a block of that kind. */
export function kindFromStart(line: string): { kind: BlockKind; text: string } | null {
  const m = /^(#{1,3}|[-*•–]|\d{1,2}[.)]|>)\s+/.exec(line);
  if (!m) return null;
  const sign = m[1]!;
  return { kind: sign[0] === '#' ? 'h' : sign === '>' ? 'key' : /\d/.test(sign) ? 'nr' : 'li', text: line.slice(m[0].length) };
}

/** Pasted text as blocks: a list stays a list, rows with tabs become a table. */
export function blocksFromText(raw: string, now: Date = new Date()): NoteBlock[] {
  const out: NoteBlock[] = [];
  let table: string[] = [];
  const flush = () => {
    if (table.length > 0) out.push(newBlock(table.length > 1 ? 'table' : 'p', table.map((r) => (table.length > 1 ? r.split('\t').map((c) => c.trim()).join(' | ') : r.replace(/\t/g, ' '))).join('\n'), now));
    table = [];
  };
  for (const line of raw.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.includes('\t') && line.trim()) {
      table.push(line);
      continue;
    }
    flush();
    if (!line.trim()) continue;
    const start = kindFromStart(line.trim());
    out.push(newBlock(start?.kind ?? 'p', (start?.text ?? line).trim(), now));
  }
  flush();
  return out;
}

/** The cells of a table typed as "a | b", one row a line. */
export const tableRows = (raw: string): string[][] => {
  const rows = raw.split('\n').filter((r) => r.trim()).map((r) => r.replace(/^\s*\||\|\s*$/g, '').split(/\||\t|;/).map((c) => c.trim()));
  const width = Math.max(0, ...rows.map((r) => r.length));
  return rows.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c))).map((r) => [...r, ...Array.from({ length: width - r.length }, () => '')]);
};
