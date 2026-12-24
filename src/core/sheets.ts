// Worksheets the learner picked from the device: their text, their headings and what they say has to be learned.
// This is the part without files: it gets what a reader found (ui/sheets/read.ts) and makes sense of it.

import { isDay } from './listRecords.ts';
import { subjectKey } from './subjects.ts';

export interface Sheet {
  id: string;
  /** The file's name. */
  name: string;
  subject: string;
  /** The test it was picked for. */
  test?: string;
  /** The day it was read. */
  day: string;
  pages: number;
  /** With "[p. 2]" where a page begins, so a course can say where something is from. */
  text: string;
  heads: string[];
  /** "Ich kann den Ersatzwiderstand berechnen" */
  goals: string[];
}

export type Reading = Pick<Sheet, 'pages' | 'text' | 'heads' | 'goals'>;

export const MAX_SHEETS = 60;
export const MAX_TEXT = 40_000;
const HEADS = 12;

// ---------- a PDF's pieces back into lines ----------

/** A piece of text as a PDF has it: where it stands and how big it is. */
export interface Piece {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
  /** The PDF says the line ends here. */
  last?: boolean;
}

export interface Line {
  text: string;
  size: number;
}

export function linesOf(pieces: readonly Piece[]): Line[] {
  const out: Line[] = [];
  let line: Piece[] = [];
  const close = () => {
    let text = '';
    let end = 0;
    for (const p of line) {
      // Letters of one word come without a gap between them.
      if (text && !/\s$/.test(text) && !/^\s/.test(p.text) && p.x - end > p.size * 0.15) text += ' ';
      text += p.text;
      end = p.x + p.width;
    }
    text = text.replace(/\s+/g, ' ').trim();
    const longest = [...line].sort((a, b) => b.text.trim().length - a.text.trim().length)[0];
    if (text) out.push({ text, size: longest!.size });
    line = [];
  };
  for (const p of pieces) {
    const before = line.at(-1);
    // An index or a power stands a little lower or higher in the same line.
    if (before && (Math.abs(p.y - before.y) > Math.max(p.size, before.size) * 0.6 || p.x < before.x - before.size)) close();
    if (p.text !== '') line.push(p);
    if (p.last && line.length > 0) close();
  }
  close();
  return out;
}

const bare = (text: string) => text.toLocaleLowerCase('de').replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();

/** The head and foot of a page that stand on most of them. */
function repeated(pages: readonly (readonly Line[])[]): Set<string> {
  if (pages.length < 3) return new Set();
  const n = new Map<string, number>();
  for (const page of pages) for (const text of new Set([...page.slice(0, 3), ...page.slice(-3)].map((l) => bare(l.text)))) n.set(text, (n.get(text) ?? 0) + 1);
  return new Set([...n].filter(([, k]) => k >= Math.max(3, pages.length * 0.6)).map(([text]) => text));
}

/** "Konden-" and "sator" are one word again. */
const joined = (lines: readonly string[]): string => lines.join('\n').replace(/(\p{Ll})[-\u00ad]\n(?=\p{Ll})(?!(?:und|oder|and|or)\b)/gu, '$1');

const FORM = /^(name|vorname|klasse|datum|date|class|fach|subject|punkte|points|note|grade|seite|page|lehrer(in)?|teacher|unterschrift|bearbeitungszeit|zeit|time|quelle|source|copyright|©|https?:)/i;
/** Headings that stand on every worksheet and name nothing. */
const ANY = /^(merke|merksatz|hinweise?|tipps?|beispiele?|info(rmation(en)?)?|arbeitsauftr(ag|äge)|wichtig|inhalt(sverzeichnis)?|einleitung|einführung|fazit|zusatz(aufgabe)?|anhang|anlagen?|example|note|hint|contents|introduction|summary|appendix|danke|vielen dank.*|fragen\??|questions\??)[\s:!.\d]*$/i;
const isHead = (text: string): boolean => text.length >= 3 && text.length <= 80 && /\p{L}{3}/u.test(text) && !FORM.test(text) && !ANY.test(text) && !LIST.test(text) && !/[_….]{3,}/.test(text) && !/[.!?,;]$/.test(text);

const once = (list: readonly string[], most: number): string[] => [...new Map(list.map((x) => [bare(x), x])).values()].slice(0, most);

export function readingOfPages(pages: readonly (readonly Line[])[]): Reading {
  const again = repeated(pages);
  const kept = pages.map((page) => page.filter((l) => !again.has(bare(l.text)) && !/^[-–\s]*\d+[-–\s]*(\/\s*\d+)?$/.test(l.text)));
  // The size most of the text is in; what is clearly bigger is a heading.
  const sizes = kept.flat().flatMap((l) => Array.from({ length: Math.ceil(l.text.length / 10) }, () => l.size)).sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)] ?? 0;
  const big = kept.flatMap((page) => {
    const heads: Line[] = [];
    page.forEach((l, i) => {
      if (l.size < body * 1.15) return;
      const before = page[i - 1];
      // A heading that runs over two lines.
      if (before && heads.at(-1)?.text.endsWith(before.text) && Math.abs(before.size - l.size) < 0.5 && /^\p{Ll}/u.test(l.text)) heads.at(-1)!.text += ` ${l.text}`;
      else heads.push({ ...l });
    });
    return heads;
  });
  // A page with nothing but big letters has no headings by size alone; its first line will do.
  const heads = big.map((l) => l.text.replace(/\s+/g, ' ').trim()).filter(isHead);
  const first = kept[0]?.slice(0, 5).map((l) => l.text).find(isHead);
  const text = kept.map((page, i) => (page.length > 0 ? `${pages.length > 1 ? `[p. ${i + 1}]\n` : ''}${joined(page.map((l) => l.text))}` : '')).filter(Boolean).join('\n\n');
  return whole(text, heads.length > 0 ? heads : first ? [first] : [], pages.length);
}

function whole(text: string, heads: readonly string[], pages: number): Reading {
  return { pages, text: text.slice(0, MAX_TEXT), heads: once(heads, HEADS), goals: goalsIn(text) };
}

/** Fewer letters than this on a page are a stamp on a scan, not text. */
export const isScan = (r: Reading): boolean => r.text.replace(/\[p\. \d+\]/g, '').replace(/[^\p{L}\d]/gu, '').length < 25 * r.pages;

// ---------- Word, PowerPoint, OpenOffice, plain text ----------

const entity = (text: string): string => text.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (all, code: string) => {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[code.toLowerCase()];
  if (named) return named;
  const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all;
});
const inside = (xml: string, tag: string): string =>
  entity([...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>|<(?:w|a):(?:tab|br|cr)\\b[^>]*/>`, 'g'))].map((m) => m[1] ?? ' ').join('')).replace(/\s+/g, ' ').trim();

export function readingOfWord(xml: string, styles = ''): Reading {
  // Styles are named in the language of the Word they were made with; what they are called inside is English.
  const headStyles = new Set([...styles.matchAll(/<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g)].filter(([, id, inner]) => /<w:name w:val="(heading \d|title|überschrift \d|titel)"/i.test(inner!) || /^(heading|berschrift|titel?$)/i.test(id!)).map(([, id]) => id));
  const lines: string[] = [];
  const heads: string[] = [];
  const sizes: { text: string; size: number }[] = [];
  for (const [p] of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
    const text = inside(p, 'w:t');
    if (!text) continue;
    // Word keeps the bullet of a list to itself.
    lines.push(/<w:numPr>/.test(p) ? `- ${text}` : text);
    const style = /<w:pStyle w:val="([^"]+)"/.exec(p)?.[1];
    if (style && (headStyles.has(style) || /^(heading|berschrift|title|titel)/i.test(style))) heads.push(text);
    sizes.push({ text, size: Number(/<w:sz w:val="(\d+)"/.exec(p)?.[1] ?? 0) });
  }
  // Most worksheets have no styles, only bigger letters.
  if (heads.length === 0) {
    const usual = sizes.map((x) => x.size).filter((x) => x > 0).sort((a, b) => a - b);
    const body = Math.max(22, usual[Math.floor(usual.length / 2)] ?? 0);
    heads.push(...sizes.filter((x) => x.size >= body * 1.15).map((x) => x.text));
  }
  if (heads.length === 0 && lines[0]) heads.push(...lines.slice(0, 5).filter(isHead).slice(0, 1));
  return whole(lines.join('\n'), heads.filter(isHead), 1);
}

export function readingOfSlides(slides: readonly string[]): Reading {
  const heads: string[] = [];
  const text = slides.map((xml, i) => {
    for (const [shape] of xml.matchAll(/<p:sp[ >][\s\S]*?<\/p:sp>/g)) if (/<p:ph\b[^>]*type="(title|ctrTitle)"/.test(shape)) heads.push(inside(shape, 'a:t'));
    const lines = [...xml.matchAll(/<a:p[ >][\s\S]*?<\/a:p>/g)].map(([p]) => inside(p, 'a:t')).filter(Boolean);
    return lines.length > 0 ? `[p. ${i + 1}]\n${lines.join('\n')}` : '';
  }).filter(Boolean).join('\n\n');
  return whole(text, heads.filter(isHead), Math.max(1, slides.length));
}

export function readingOfOpenOffice(xml: string): Reading {
  const lines: string[] = [];
  const heads: string[] = [];
  for (const [, tag, inner] of xml.matchAll(/<text:(h|p)\b[^>]*>([\s\S]*?)<\/text:\1>/g)) {
    const text = entity(inner!.replace(/<text:(s|tab|line-break)\b[^>]*\/>/g, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    lines.push(text);
    if (tag === 'h') heads.push(text);
  }
  if (heads.length === 0) heads.push(...lines.slice(0, 5).filter(isHead).slice(0, 1));
  return whole(lines.join('\n'), heads.filter(isHead), 1);
}

export function readingOfText(raw: string): Reading {
  const lines = raw.replace(/\r\n?/g, '\n').replace(/^\ufeff/, '').split('\n').map((x) => x.trim());
  const heads = lines.flatMap((x, i) => {
    if (/^#{1,4}\s/.test(x)) return [x.replace(/^#+\s*/, '')];
    // A short line on its own, with something under it.
    return x && !lines[i - 1] && lines.slice(i + 1).some(Boolean) && x.split(/\s+/).length <= 7 && !/^[-*•]/.test(x) ? [x.replace(/:$/, '')] : [];
  });
  return whole(lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), heads.filter(isHead), 1);
}

// ---------- what has to be learned ----------

const CAN = /^(?:[-–•*▪◦☐□○✓✔\d.)\s]*)(?:(?:ich|du|wir|sie|die schüler(?:innen)?(?: und schüler)?)\s+(?:kann|kannst|können|weiß|weißt|kenne|kennst|kennen)|i\s+(?:can|know)|you\s+(?:can|know))\s+(.{4,140})$/i;
const LIST = /(lernziele?|kompetenzen|checkliste|das\s+(?:musst|solltest|sollst|kannst)\s+du\s+(?:können|wissen)?|klausurrelevant|themen\s+(?:der|für die)\s+(?:klausur|arbeit|prüfung)|klausurthemen|learning (?:goals|objectives)|you should (?:know|be able))[^.]{0,30}:?\s*$/i;
const BULLET = /^\s*(?:[-–•*▪◦☐□○✓✔]|\d{1,2}[.)])\s*(.{3,140})$/;

/** The goals a sheet lists: "Ich kann …", or the points under "Lernziele". */
export function goalsIn(text: string): string[] {
  const out: string[] = [];
  let listed = false;
  let bullets = false;
  /** The last goal may go on in the next line. */
  let open = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    // Some PDFs lose their bullets: short lines right below the heading are the list.
    const marked = listed ? BULLET.exec(line)?.[1] : undefined;
    bullets = listed && (bullets || marked !== undefined);
    const point = listed ? (marked ?? (!bullets && line.length <= 60 && /^\p{Lu}/u.test(line) && !/[.!?:]$/.test(line) ? line : undefined)) : undefined;
    const goal = CAN.exec(line)?.[1] ?? point;
    if (goal) out.push(goal);
    else if (open && /^\p{Ll}/u.test(line)) out.push(`${out.pop()} ${line}`);
    else listed = LIST.test(line);
    open = (goal !== undefined || open) && !/[.;:!?]$/.test(line) && !LIST.test(line);
  }
  return once(out.map((x) => x.replace(/[.;,]+$/, '').trim()), 20);
}

// ---------- the list on this device ----------

export function readSheets(raw: unknown): Sheet[] {
  const texts = (v: unknown, most: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, most) : []);
  return (Array.isArray(raw) ? (raw as (Partial<Sheet> | null)[]) : []).flatMap((s) =>
    s && typeof s.id === 'string' && s.id && typeof s.name === 'string' && typeof s.subject === 'string' && isDay(s.day) && typeof s.text === 'string'
      ? [{ id: s.id, name: s.name, subject: s.subject, ...(typeof s.test === 'string' && s.test ? { test: s.test } : {}), day: s.day, pages: Number.isInteger(s.pages) && s.pages! > 0 ? s.pages! : 1, text: s.text.slice(0, MAX_TEXT), heads: texts(s.heads, HEADS), goals: texts(s.goals, 20) }]
      : []
  );
}

/** "AB_4 Kondensator.pdf" in the course room and "AB 4 Kondensator (1).pdf" on the phone are the same file. */
export const fileKey = (name: string): string => name.toLocaleLowerCase('de').normalize('NFC').replace(/\.\w{2,5}$/, '').replace(/\s*\(\d+\)$/, '').replace(/[\s_\-.+]+/g, ' ').trim();

/** A file that is picked again takes the place of the old one. */
export const putSheet = (all: readonly Sheet[], sheet: Sheet): Sheet[] => [...all.filter((x) => !(fileKey(x.name) === fileKey(sheet.name) && subjectKey(x.subject) === subjectKey(sheet.subject))), sheet];

/** The sheets as material for a course, each with its name. When it is too much for a chat, each gives up a part. */
export function sheetMaterial(sheets: readonly Pick<Sheet, 'name' | 'text'>[], room: number): { text: string; cut: boolean } {
  let left = room;
  let cut = false;
  const taken = new Map<string, string>();
  // The short ones first: what they leave over goes to the long ones.
  [...sheets].sort((a, b) => a.text.length - b.text.length).forEach((s, i, list) => {
    const share = Math.floor(left / (list.length - i));
    const text = s.text.length <= share ? s.text : s.text.slice(0, Math.max(0, share)).replace(/\s+\S*$/, ' …');
    if (text.length < s.text.length) cut = true;
    left -= Math.min(left, text.length);
    taken.set(s.name, text);
  });
  return { text: sheets.map((s) => `=== ${s.name} ===\n${taken.get(s.name)}`).join('\n\n'), cut };
}
