// Which version's news somebody has seen. SEEN is this device's note. READ goes to the other devices with the
// sync, so that the page does not come up again on each: it is only written once the page was really open.

import { BEFORE_NEWS, newerVersion, VERSION } from './version.ts';

const SEEN = 'courseify.newsSeen';
const READ = 'courseify.newsRead';

function get(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function set(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* blocked: nothing is remembered, and nothing shows by itself either */
  }
}

/** At the start. Somebody new has missed nothing; who was here before the page existed starts with what came after. */
export function startNews(firstVisit: boolean): void {
  if (!get(SEEN)) set(SEEN, firstVisit ? VERSION : BEFORE_NEWS);
}

/** The newest version whose news was seen, here or on another device. Without a note, nothing counts as new. */
export function lastSeen(): string {
  const seen = get(SEEN);
  return seen ? newerVersion(seen, get(READ)) : VERSION;
}

/** Nothing to tell in this version. */
export const passNews = (): void => set(SEEN, newerVersion(VERSION, get(SEEN)));

/** The page was opened. */
export function newsRead(): void {
  passNews();
  set(READ, newerVersion(VERSION, get(READ)));
}

export const readVersion = (): string => get(READ);
export const takeRead = (version: string): void => {
  if (version) set(READ, newerVersion(version, get(READ)));
};
