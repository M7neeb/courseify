// Opens a file the learner picked and gets the text out of it, all on the device.

import { readZip } from '../../core/anki.ts';
import { isScan, linesOf, readingOfOpenOffice, readingOfPages, readingOfSlides, readingOfText, readingOfWord, type Line, type Piece, type Reading } from '../../core/sheets.ts';

/** Why a file could not be read. The texts are `sheets.problem.<code>`. */
export type SheetProblem = 'type' | 'old' | 'big' | 'locked' | 'scan' | 'empty' | 'broken' | 'offline';
export class SheetError extends Error {
  readonly code: SheetProblem;
  constructor(code: SheetProblem) {
    super(code);
    this.code = code;
  }
}

export const ACCEPT = '.pdf,.docx,.pptx,.odt,.odp,.txt,.md,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.oasis.opendocument.text,application/vnd.oasis.opendocument.presentation';
const BIG = 60 * 1024 * 1024;
/** A whole book is no worksheet: this many pages are read. */
export const MOST_PAGES = 80;

async function readPdf(bytes: Uint8Array): Promise<Reading> {
  const [pdf, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]).catch(() => {
    throw new SheetError('offline');
  });
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({ data: bytes, disableFontFace: true, verbosity: 0 });
  try {
    const doc = await task.promise.catch((error: unknown) => {
      throw new SheetError((error as Error)?.name === 'PasswordException' ? 'locked' : 'broken');
    });
    const pages: Line[][] = [];
    for (let n = 1; n <= Math.min(doc.numPages, MOST_PAGES); n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      const pieces = items.flatMap((x): Piece[] => {
        if (!('str' in x)) return [];
        const [, , c, d, e, f] = x.transform as number[];
        return [{ text: x.str, x: e!, y: f!, width: x.width, size: Math.hypot(c!, d!), last: x.hasEOL }];
      });
      pages.push(linesOf(pieces));
      page.cleanup();
    }
    return readingOfPages(pages);
  } finally {
    void task.destroy();
  }
}

const slideNumber = (name: string) => Number(/(\d+)\.xml$/.exec(name)?.[1] ?? 0);

async function readOffice(bytes: Uint8Array): Promise<Reading> {
  const files = await readZip(bytes, (name) => /^(word\/(document|styles)\.xml|ppt\/slides\/slide\d+\.xml|content\.xml)$/.test(name)).catch(() => {
    throw new SheetError('broken');
  });
  const text = (name: string) => new TextDecoder().decode(files.get(name) ?? new Uint8Array());
  if (files.has('word/document.xml')) return readingOfWord(text('word/document.xml'), text('word/styles.xml'));
  const slides = [...files.keys()].filter((x) => x.startsWith('ppt/')).sort((a, b) => slideNumber(a) - slideNumber(b));
  if (slides.length > 0) return readingOfSlides(slides.map(text));
  if (files.has('content.xml')) return readingOfOpenOffice(text('content.xml'));
  throw new SheetError('type');
}

/** Goes by what is in the file, not by its name: files from a school's app often have none that helps. */
export async function readSheet(file: File): Promise<Reading> {
  if (file.size > BIG) throw new SheetError('big');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const starts = (...codes: number[]) => codes.every((c, i) => bytes[i] === c);
  let reading: Reading;
  // Asked before it is read: the reader takes the bytes with it.
  const isPdf = new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-');
  if (isPdf) reading = await readPdf(bytes);
  else if (starts(0x50, 0x4b, 3, 4)) reading = await readOffice(bytes);
  else if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new SheetError('old');
  else if (file.type.startsWith('image/')) throw new SheetError('scan');
  else if (/\.(txt|md|csv|text)$/i.test(file.name) || file.type.startsWith('text/')) {
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      // Older Windows programs still write this.
      text = new TextDecoder('windows-1252').decode(bytes);
    }
    reading = readingOfText(text);
  } else throw new SheetError('type');
  if (!/[\p{L}\d]/u.test(reading.text.replace(/\[p\. \d+\]/g, ''))) throw new SheetError(isPdf ? 'scan' : 'empty');
  if (isPdf && isScan(reading)) throw new SheetError('scan');
  return reading;
}
