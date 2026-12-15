// Anki files in the browser: sql.js and the zstd decoder are only loaded when a deck is opened or
// saved, so they never slow down the app's start.

import { readApkg, writeApkg, type DeckRead, type SqlJs } from '../core/anki.ts';
import type { Lang } from '../core/localize.ts';
import type { Course } from '../core/types.ts';

let sqlReady: Promise<SqlJs> | null = null;

function loadSql(): Promise<SqlJs> {
  const base = `${import.meta.env.BASE_URL}sql/`;
  sqlReady ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${base}sql-wasm.js`;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('sql.js did not load'));
    document.head.append(script);
  }).then(() => {
    const init = (window as unknown as { initSqlJs: (o: { locateFile: (f: string) => string }) => Promise<SqlJs> }).initSqlJs;
    return init({ locateFile: (file) => base + file });
  });
  sqlReady.catch(() => (sqlReady = null));
  return sqlReady;
}

export async function openApkg(file: File): Promise<DeckRead & { title: string }> {
  const [SQL, { decompress }] = await Promise.all([loadSql(), import('fzstd')]);
  return readApkg(new Uint8Array(await file.arrayBuffer()), SQL, decompress);
}

/** Downloads the course as an Anki deck; false when it has no cards to make. */
export async function saveApkg(course: Course, lang: Lang, title: string): Promise<boolean> {
  const bytes = writeApkg(course, lang, title, await loadSql());
  if (!bytes) return false;
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${course.id}.apkg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
