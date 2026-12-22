// Hearing the language a course teaches: which stretches of a text are in that language, and what a
// voice should say for each. A course names the voice in `voice` ("de-DE"). When it explains in
// another script (Urdu, Russian), every Latin stretch in its text is the taught language.

import type { Course, Question } from './types.ts';

export interface SayRun {
  start: number;
  end: number;
  /** What the voice says, without markup, gaps and plural endings. */
  say: string;
}

export interface CourseVoice {
  lang: string;
  /** The taught language can be told from the explanation by its script, so words in running text can be tapped. */
  inline: boolean;
}

const LATIN = 'A-Za-z\\u00C0-\\u024F';
// Starts at a letter, goes on over spaces, digits, sentence marks and ___ gaps, ends at a letter, digit, gap or mark.
// A colon ends it ("Ali: Guten Tag!" is a name and a line), and so do slashes, arrows, = and brackets.
const RUN = new RegExp(`[${LATIN}](?:[${LATIN}0-9_ \\u00A0\\-,.;!?…'’&]*[${LATIN}0-9_.!?…])?`, 'g');
const NOT_LATIN = /[^\p{Script=Latin}\P{L}]/u;
const VOWEL = /[aeiouyäöüàáèéê]/i;

/** The voice of a course, or null when it teaches no language to listen to. */
export function courseVoice(course: Course | undefined): CourseVoice | null {
  const lang = course?.voice;
  if (typeof lang !== 'string' || !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang)) return null;
  const names = [course!.title, ...course!.modules.flatMap((m) => [m.title, m.summary ?? ''])].join(' ');
  return { lang, inline: NOT_LATIN.test(names) };
}

/** A stretch as a voice should say it: "der Tisch, -e" without the ending, a gap as a pause. */
export function spoken(text: string): string {
  return text
    .replace(/[\u2066-\u2069\u200E\u200F]/g, '')
    .replace(/[*`~]+/g, '')
    .replace(/,\s*[-¨][^\s,]*/g, '')
    .replace(/_+/g, ' … ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function worthSaying(run: string, before: string): boolean {
  // An ending such as "-en", part of a number or code, or letters nobody can pronounce ("sch").
  if (/[-¨0-9_]$/.test(before)) return false;
  const letters = run.replace(new RegExp(`[^${LATIN}]`, 'g'), '');
  if (letters.length <= 1) return /^\S$/.test(run.trim());
  return VOWEL.test(run) || letters === letters.toUpperCase();
}

/** The stretches of `text` in the taught (Latin) script. */
export function sayRuns(text: string): SayRun[] {
  const out: SayRun[] = [];
  for (const m of text.matchAll(RUN)) {
    if (!worthSaying(m[0], text.slice(0, m.index))) continue;
    const say = spoken(m[0]);
    if (say) out.push({ start: m.index, end: m.index + m[0].length, say });
  }
  return out;
}

/** Everything in a text that is in the taught script, for one button ("die Frau → die Frauen"). Empty when there is none. */
export function sayAll(text: string): string {
  return sayRuns(text.replace(/[*`]+/g, '').replace(/,\s*[-¨][^\s,]*/g, ''))
    .map((r) => r.say)
    .join(', ');
}

/** True when a text is in the taught script from start to end, as an answer option is. */
export function isAllTaught(text: string): boolean {
  return !NOT_LATIN.test(text) && sayRuns(text).length > 0;
}

/**
 * The whole right sentence of an answered question, to hear it once more: the line with its gap
 * filled, the pieces in order, or the right option. Empty when the answer is not in the taught language.
 */
export function rightSentence(q: Question): string {
  if (typeof q.say === 'string' && q.say.trim() !== '') return spoken(q.say);
  const first = Array.isArray(q.answer) ? q.answer[0] : q.answer;
  if (q.kind === 'fill-blank' && typeof first === 'string') {
    const line = q.prompt.split('\n').find((l) => l.includes('___')) ?? '';
    const words = first.split(/\s*(?:,|\.\.\.|…|\/)\s*/);
    const gaps = line.match(/_{3,}/g)?.length ?? 0;
    let i = 0;
    const filled = line.replace(/_{3,}/g, () => (gaps > 1 && words.length === gaps ? (words[i++] ?? '') : first));
    if (gaps > 1 && words.length !== gaps) return '';
    return isAllTaught(first) ? sayAll(filled) : '';
  }
  if (q.kind === 'short-answer' && typeof first === 'string') return isAllTaught(first) ? spoken(first) : '';
  if (q.kind === 'multiple-choice' && typeof q.answer === 'number') {
    const option = q.options?.[q.answer] ?? '';
    return isAllTaught(option) ? spoken(option) : '';
  }
  if (q.kind === 'ordering') {
    const items = q.items ?? [];
    return items.length > 0 && items.every(isAllTaught) ? spoken(items.join(' ')) : '';
  }
  return '';
}

export interface LinePart {
  text: string;
  bold: boolean;
  code: boolean;
  /** A formula; its source is the text. Set when it stands on a line of its own. */
  tex?: 'inline' | 'display';
}

// The same formulas full Markdown knows (markdown.ts): "$5 and $10" stays text.
const FORMULA = /\$\$(?!\s)([^$]+?)(?<!\s)\$\$|\$(?![\s$])([^$\n]+?)(?<![\s\\])\$(?!\d)|\\\(([\s\S]+?)\\\)/g;

/** A text cut at its **bold**, `code` and $formulas$, for places that show one line without full Markdown. */
export function lineParts(text: string): LinePart[] {
  const out: LinePart[] = [];
  text.split('`').forEach((piece, i) => {
    // An odd piece is code only when its closing backtick exists.
    if (i % 2 === 1) {
      if (piece) out.push({ text: piece, bold: false, code: true });
      return;
    }
    let last = 0;
    for (const m of piece.matchAll(/\*\*(?=\S)([^*]+?)(?<=\S)\*\*/g)) {
      out.push(...formulas(piece.slice(last, m.index), false), ...formulas(m[1]!, true));
      last = m.index + m[0].length;
    }
    out.push(...formulas(piece.slice(last), false));
  });
  return out;
}

function formulas(piece: string, bold: boolean): LinePart[] {
  const out: LinePart[] = [];
  let last = 0;
  for (const m of piece.matchAll(FORMULA)) {
    if (m.index > last) out.push({ text: piece.slice(last, m.index), bold, code: false });
    out.push({ text: (m[1] ?? m[2] ?? m[3])!, bold, code: false, tex: m[1] === undefined ? 'inline' : 'display' });
    last = m.index + m[0].length;
  }
  if (last < piece.length) out.push({ text: piece.slice(last), bold, code: false });
  return out;
}

// Voices Apple ships for fun or for screen readers. They come first in the alphabet, so "the first
// German voice" would often be one of them.
const NOVELTY = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|junior|kathy|organ|ralph|superstar|trinoids|whisper|wobble|zarvox)\b/i;
const NATURAL = /\b(premium|enhanced|erweitert|natural|neural|siri|google)\b/i;

/** The voices for a language, best first. */
export function rankVoices<V extends { name: string; lang: string; localService?: boolean; default?: boolean }>(voices: readonly V[], lang: string): V[] {
  const tag = (l: string) => l.replace('_', '-').toLowerCase();
  const want = tag(lang);
  const base = want.slice(0, want.indexOf('-') < 0 ? undefined : want.indexOf('-'));
  const score = (v: V) =>
    (NOVELTY.test(v.name) ? -100 : 0) + (tag(v.lang) === want ? 20 : 0) + (NATURAL.test(v.name) ? 10 : 0) + (v.localService ? 4 : 0) + (v.default ? 1 : 0);
  return voices
    .filter((v) => tag(v.lang).split('-')[0] === base)
    .map((v, i) => ({ v, i }))
    .sort((a, b) => score(b.v) - score(a.v) || a.i - b.i)
    .map((x) => x.v);
}

/** Another real voice for the second speaker of a conversation, from a list ranked by `rankVoices`. */
export function secondVoice<V extends { name: string; lang: string }>(ranked: readonly V[]): V | undefined {
  const plain = (v: V) => v.name.replace(/\s*\(.*$/, '').toLowerCase();
  const first = ranked[0];
  return first && ranked.slice(1).find((v) => !NOVELTY.test(v.name) && plain(v) !== plain(first) && v.lang.slice(0, 2) === first.lang.slice(0, 2));
}

export interface DialogueLine {
  who: string;
  text: string;
  translation?: string;
}

export function dialogueLines(raw: unknown): DialogueLine[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((l) => {
    const line = l as Partial<DialogueLine> | null;
    if (!line || typeof line.text !== 'string' || line.text.trim() === '') return [];
    return [{ who: typeof line.who === 'string' ? line.who : '', text: line.text, ...(typeof line.translation === 'string' && line.translation.trim() ? { translation: line.translation } : {}) }];
  });
}
