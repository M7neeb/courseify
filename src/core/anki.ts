// Anki decks (.apkg) in and out, all in the browser. An .apkg is a zip with a SQLite database in
// it: older Anki writes "collection.anki21" (or .anki2), Anki 2.1.50 and later "collection.anki21b",
// compressed with zstd. Reading takes each note's first two fields as front and back; the course is
// then built like any term list. Writing makes a plain Basic deck that every Anki version opens.
// The database work itself runs in the SQL worker; this file is the pure part around it.

import { marked } from 'marked';
import { resolveFlashcards, resolveQuestion, type Lang } from './localize.ts';
import type { Block, Course, Question } from './types.ts';
import type { Term } from './termList.ts';

// ---------- zip ----------

/** The files in a zip (stored or deflated entries, which is all Anki and Office write), or only the ones that are wanted. */
export async function readZip(bytes: Uint8Array, want: (name: string) => boolean = () => true): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('not a zip file');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('broken zip directory');
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (!want(name)) {
      at += 46 + nameLength + extra + comment;
      continue;
    }
    if (method === 0) files.set(name, data);
    else if (method === 8) {
      const out = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      files.set(name, new Uint8Array(await new Response(out).arrayBuffer()));
    }
    at += 46 + nameLength + extra + comment;
  }
  return files;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A zip with the files stored as they are (Anki does not need them compressed). */
export function writeZip(files: [string, Uint8Array][]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameBytes = new TextEncoder().encode(name);
    const crc = crc32(data);
    const head = new Uint8Array(30 + nameBytes.length);
    const h = new DataView(head.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(8, 0, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true);
    h.setUint32(22, data.length, true);
    h.setUint16(26, nameBytes.length, true);
    head.set(nameBytes, 30);
    const dir = new Uint8Array(46 + nameBytes.length);
    const d = new DataView(dir.buffer);
    d.setUint32(0, 0x02014b50, true);
    d.setUint16(4, 20, true);
    d.setUint16(6, 20, true);
    d.setUint32(16, crc, true);
    d.setUint32(20, data.length, true);
    d.setUint32(24, data.length, true);
    d.setUint16(28, nameBytes.length, true);
    d.setUint32(42, offset, true);
    dir.set(nameBytes, 46);
    parts.push(head, data);
    central.push(dir);
    offset += head.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, size, true);
  e.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const p of [...parts, ...central, end]) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// ---------- reading a deck ----------

/** The database inside an .apkg, newest format first; `zstd` decompresses the .anki21b one. */
export function collectionFile(files: Map<string, Uint8Array>): { bytes: Uint8Array; zstd: boolean } | null {
  const newest = files.get('collection.anki21b');
  if (newest) return { bytes: newest, zstd: true };
  const file = files.get('collection.anki21') ?? files.get('collection.anki2');
  return file ? { bytes: file, zstd: false } : null;
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** A field's HTML as plain text: line breaks kept as spaces, pictures and sounds left out. */
export function htmlToText(html: string): string {
  return html
    .replace(/\[sound:[^\]]*\]/g, ' ')
    .replace(/<(br|\/div|\/p|\/li)\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
      if (code[0] === '#') {
        const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[code.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export interface DeckRead {
  terms: Term[];
  /** Cloze notes, which have no front and back to make a term from. */
  cloze: number;
  /** Notes whose front or back is empty once the HTML is gone (a picture-only card, say). */
  empty: number;
  duplicates: string[];
}

/** Turns the notes' field strings (fields joined by \x1f) into terms. */
export function notesToTerms(fields: string[]): DeckRead {
  const out: DeckRead = { terms: [], cloze: 0, empty: 0, duplicates: [] };
  const seen = new Set<string>();
  for (const flds of fields) {
    const [front = '', back = ''] = flds.split('\x1f');
    if (/\{\{c\d+::/.test(flds)) {
      out.cloze++;
      continue;
    }
    const term = htmlToText(front);
    const meaning = htmlToText(back);
    if (!term || !meaning) {
      out.empty++;
      continue;
    }
    const key = term.toLowerCase();
    if (seen.has(key)) {
      out.duplicates.push(term);
      continue;
    }
    seen.add(key);
    out.terms.push({ term, meaning });
  }
  return out;
}

/** A course title from an Anki deck name ("Elektrotechnik::Grundlagen"; newer Anki uses \x1f). */
export function deckTitle(name: string): string {
  return name.split(/::|\x1f/).map((p) => p.trim()).filter(Boolean).join(': ');
}

// ---------- writing a deck ----------

export interface Note {
  front: string;
  back: string;
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Course text (Markdown with $math$) as an Anki field: HTML for the formatting, \( \) and \[ \]
 * for the formulas, which Anki shows with MathJax. Raw HTML in the text is shown as text.
 */
export function fieldHtml(text: string): string {
  const math: string[] = [];
  const keep = (tex: string, display: boolean) => {
    math.push(display ? `\\[${tex}\\]` : `\\(${tex}\\)`);
    return `\u0000${math.length - 1}\u0000`;
  };
  const guarded = escapeHtml(text)
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex: string) => keep(tex, true))
    .replace(/\$([^$\n]+?)\$/g, (_, tex: string) => keep(tex, false));
  const html = (marked.parseInline(guarded, { async: false, breaks: true }) as string).trim();
  return html.replace(/\u0000(\d+)\u0000/g, (_, i: string) => math[Number(i)]);
}

function answerText(q: Question, words: { yes: string; no: string }): string | null {
  const options = q.options ?? [];
  switch (q.kind) {
    case 'multiple-choice':
      return typeof q.answer === 'number' ? (options[q.answer] ?? null) : null;
    case 'multi-select':
      return Array.isArray(q.answer) ? (q.answer as number[]).map((i) => options[i]).filter(Boolean).join(', ') || null : null;
    case 'true-false':
      return typeof q.answer === 'boolean' ? (q.answer ? words.yes : words.no) : null;
    case 'numeric':
      return typeof q.answer === 'number' ? String(q.answer) : null;
    case 'comma':
    case 'short-answer':
    case 'fill-blank':
      return Array.isArray(q.answer) ? String(q.answer[0] ?? '') || null : typeof q.answer === 'string' ? q.answer : null;
    default:
      return null;
  }
}

function blocksOf(course: Course): Block[] {
  const out: Block[] = [];
  for (const m of course.modules) {
    for (const l of m.lessons) out.push(...l.blocks);
    if (m.test) out.push(m.test);
  }
  if (course.finalExam) out.push(course.finalExam);
  return out;
}

/** The course's flashcards and its questions with a one-line answer, as Anki notes. */
export function courseNotes(course: Course, lang: Lang): Note[] {
  const words = lang === 'de' ? { yes: 'Wahr', no: 'Falsch' } : { yes: 'True', no: 'False' };
  const notes: Note[] = [];
  const seen = new Set<string>();
  const add = (front: string, back: string) => {
    const f = front.trim();
    const b = back.trim();
    if (!f || !b || seen.has(f)) return;
    seen.add(f);
    notes.push({ front: fieldHtml(f), back: fieldHtml(b) });
  };
  for (const block of blocksOf(course)) {
    if (block.type === 'flashcards') for (const card of resolveFlashcards(block, lang)) add(card.front, card.back);
    if (block.pretest === true || !Array.isArray(block.questions)) continue;
    for (const raw of block.questions as Question[]) {
      const q = resolveQuestion(raw, lang);
      const answer = answerText(q, words);
      if (answer) add(q.prompt, q.explanation ? `${answer}\n\n${q.explanation}` : answer);
    }
  }
  return notes;
}

/** A stable note id for Anki, so exporting the same course again updates the notes it made before. */
function guidFor(courseId: string, front: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (const ch of `${courseId}\x1f${front}`) {
    const c = ch.codePointAt(0)!;
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}

export interface DeckSql {
  /** Run once: the tables and the collection row. */
  setup: string;
  /** Each statement run once per row. */
  inserts: { sql: string; rows: (string | number)[][] }[];
  deckId: number;
}

const MODEL_ID = 1_607_392_319;
const SCHEMA = `CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null);
CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null);
CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
CREATE INDEX ix_notes_usn on notes (usn);
CREATE INDEX ix_cards_usn on cards (usn);
CREATE INDEX ix_revlog_usn on revlog (usn);
CREATE INDEX ix_cards_nid on cards (nid);
CREATE INDEX ix_cards_sched on cards (did, queue, due);
CREATE INDEX ix_revlog_cid on revlog (cid);
CREATE INDEX ix_notes_csum on notes (csum);`;

const sqlString = (text: string) => `'${text.replace(/'/g, "''")}'`;

/** Everything the SQL worker needs to build the deck's database (the old schema every Anki reads). */
export function deckSql(course: Course, notes: Note[], deckName: string, now: Date = new Date()): DeckSql {
  const secs = Math.floor(now.getTime() / 1000);
  const deckId = 1_000_000_000 + (parseInt(guidFor(course.id, '').slice(0, 6), 36) % 1_000_000_000);
  const model = {
    [MODEL_ID]: {
      id: MODEL_ID,
      name: 'Courseify',
      type: 0,
      mod: secs,
      usn: -1,
      sortf: 0,
      did: deckId,
      tmpls: [{ name: 'Card 1', ord: 0, qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}', bqfmt: '', bafmt: '', did: null, bfont: '', bsize: 0 }],
      flds: ['Front', 'Back'].map((name, ord) => ({ name, ord, sticky: false, rtl: false, font: 'Arial', size: 20, media: [] })),
      css: '.card {\n font-family: arial;\n font-size: 20px;\n text-align: center;\n color: black;\n background-color: white;\n}\n',
      latexPre: '\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n',
      latexPost: '\\end{document}',
      latexsvg: false,
      req: [[0, 'all', [0]]],
      tags: [],
      vers: []
    }
  };
  const day = [0, 0];
  const deck = (id: number, name: string) => ({ id, name, desc: '', conf: 1, dyn: 0, collapsed: false, extendNew: 10, extendRev: 50, mod: secs, usn: -1, lrnToday: day, newToday: day, revToday: day, timeToday: day });
  const decks = { 1: deck(1, 'Default'), [deckId]: deck(deckId, deckName) };
  const dconf = {
    1: {
      id: 1,
      name: 'Default',
      mod: 0,
      usn: 0,
      maxTaken: 60,
      autoplay: true,
      timer: 0,
      replayq: true,
      new: { bury: true, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 7], order: 1, perDay: 20, separate: true },
      lapse: { delays: [10], leechAction: 0, leechFails: 8, minInt: 1, mult: 0 },
      rev: { bury: true, ease4: 1.3, fuzz: 0.05, ivlFct: 1, maxIvl: 36500, minSpace: 1, perDay: 100 }
    }
  };
  const conf = { activeDecks: [1], curDeck: 1, curModel: String(MODEL_ID), nextPos: 1, sortType: 'noteFld', sortBackwards: false, addToCur: true, newSpread: 0, collapseTime: 1200, timeLim: 0, estTimes: true, dueCounts: true, newBury: true };
  const col = `INSERT INTO col VALUES(1, ${secs}, ${secs * 1000}, ${secs * 1000}, 11, 0, 0, 0, ${sqlString(JSON.stringify(conf))}, ${sqlString(JSON.stringify(model))}, ${sqlString(JSON.stringify(decks))}, ${sqlString(JSON.stringify(dconf))}, '{}');`;
  // Note and card ids are millisecond times in Anki; one per note, cards after the notes.
  const base = now.getTime();
  const noteRows = notes.map((note, i) => [base + i, guidFor(course.id, note.front), MODEL_ID, secs, -1, '', `${note.front}\x1f${note.back}`, note.front, 0, 0, '']);
  const cardRows = notes.map((_, i) => [base + notes.length + i, base + i, deckId, 0, secs, -1, 0, 0, i + 1, 0, 0, 0, 0, 0, 0, 0, 0, '']);
  return {
    setup: `${SCHEMA}\n${col}`,
    inserts: [
      { sql: 'INSERT INTO notes VALUES(?,?,?,?,?,?,?,?,?,?,?);', rows: noteRows },
      { sql: 'INSERT INTO cards VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?);', rows: cardRows }
    ],
    deckId
  };
}

// ---------- the database ----------

/** The parts of a sql.js database used here. */
export interface SqlDb {
  exec(sql: string): { columns: string[]; values: unknown[][] }[];
  run(sql: string, params?: (string | number)[]): void;
  export(): Uint8Array;
  close(): void;
}
export interface SqlJs {
  Database: new (data?: Uint8Array) => SqlDb;
}

function rows(db: SqlDb, sql: string): unknown[][] {
  try {
    return db.exec(sql)[0]?.values ?? [];
  } catch {
    return [];
  }
}

/** The notes' fields and the name of the deck most cards are in. Works on both database formats. */
export function readDeck(db: SqlDb): { fields: string[]; deckName: string } {
  const fields = rows(db, 'SELECT flds FROM notes ORDER BY id').map((r) => String(r[0] ?? ''));
  const did = String(rows(db, 'SELECT did, COUNT(*) AS n FROM cards GROUP BY did ORDER BY n DESC LIMIT 1')[0]?.[0] ?? '');
  // Newer Anki keeps decks in a table; older Anki as JSON in the col row.
  let deckName = String(rows(db, `SELECT name FROM decks WHERE id = ${Number(did) || 0}`)[0]?.[0] ?? '');
  if (!deckName) {
    try {
      const decks = JSON.parse(String(rows(db, 'SELECT decks FROM col')[0]?.[0] ?? '{}')) as Record<string, { name?: string }>;
      deckName = decks[did]?.name ?? '';
    } catch {
      deckName = '';
    }
  }
  return { fields, deckName };
}

/** Reads an .apkg into terms; `unzstd` decompresses newer files, `SQL` is sql.js. */
export async function readApkg(bytes: Uint8Array, SQL: SqlJs, unzstd: (data: Uint8Array) => Uint8Array): Promise<DeckRead & { title: string }> {
  const file = collectionFile(await readZip(bytes));
  if (!file) throw new Error('no collection');
  const db = new SQL.Database(file.zstd ? unzstd(file.bytes) : file.bytes);
  try {
    const { fields, deckName } = readDeck(db);
    return { ...notesToTerms(fields), title: deckTitle(deckName) };
  } finally {
    db.close();
  }
}

/** Builds the .apkg for a course. Null when the course has nothing that fits on a card. */
export function writeApkg(course: Course, lang: Lang, title: string, SQL: SqlJs, now: Date = new Date()): Uint8Array<ArrayBuffer> | null {
  const notes = courseNotes(course, lang);
  if (notes.length === 0) return null;
  const plan = deckSql(course, notes, title, now);
  const db = new SQL.Database();
  try {
    db.exec(plan.setup);
    for (const step of plan.inserts) for (const row of step.rows) db.run(step.sql, row);
    return writeZip([
      ['collection.anki2', db.export()],
      ['media', new TextEncoder().encode('{}')]
    ]);
  } finally {
    db.close();
  }
}
