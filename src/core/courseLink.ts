// A course inside a link. The course is compressed and written after the "#", which browsers never
// send to a server: the link carries the course itself, and opening it shows what it holds before
// anything is added. Very big courses go as a file instead, because chat apps cut long links.

import type { Course } from './types.ts';

/** Longest link part we hand out; above this, share the course as a file. */
export const LINK_MAX = 60_000;
const PREFIX = 'add/';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeCourse(course: Course): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(course)) as Uint8Array<ArrayBuffer>;
  return toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

/** The course data in a link, or null when the link is cut off or not a course link. */
export async function decodeCourse(data: string): Promise<unknown> {
  try {
    const bytes = await pipe(fromBase64Url(data.trim()), new DecompressionStream('deflate-raw'));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

/** The full link for a course, or null when it is too big for one. */
export async function courseLink(course: Course, base: string): Promise<string | null> {
  const data = await encodeCourse(course);
  if (data.length > LINK_MAX) return null;
  return `${base.split('#')[0]}#/${PREFIX}${data}`;
}
