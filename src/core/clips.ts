// Recorded voices of a language course: a course file can carry a short recording for each text it
// says (`clips`). They are taken out of the course when it is added and kept beside it, so the
// course itself stays small to save and to sync.

import type { Course } from './types.ts';

/** The recordings in a course file: what is said -> an MP3, as base64. */
export type Clips = Record<string, string>;

/** The name of a text's recording. Capitals and the end of the sentence make no difference to the ear; a question does. */
export function clipKey(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u2066-\u2069\u200E\u200F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s.!…,;:]+$/, '')
    .replace(/^[\s.!…,;:]+/, '');
}

/** The same words said by a certain person of a conversation, for when two people say them. */
export function speakerKey(who: string, text: string): string {
  return `${clipKey(who)}> ${clipKey(text)}`;
}

/** A course without its recordings, and the recordings. The course remembers how many it came with. */
export function splitClips(course: Course): { course: Course; clips: Clips | null } {
  const { clips, ...rest } = course as Course & { clips?: unknown };
  if (typeof clips !== 'object' || clips === null || Array.isArray(clips)) return { course: clips === undefined ? course : rest, clips: null };
  const good = Object.entries(clips).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '');
  if (good.length === 0) return { course: rest, clips: null };
  return { course: { ...rest, clipCount: good.length }, clips: Object.fromEntries(good) };
}

export function clipBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function clipText(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
