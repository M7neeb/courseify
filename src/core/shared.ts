// A computer that others use too, at school or in a library. Nothing of the learner is written down there:
// the database and the small notes in localStorage live in this tab's memory and are gone when it closes.

const NEXT = 'courseify:nextIsShared';
const LEFT = 'courseify:leftShared';

/** Every key this app keeps in localStorage. Other pages live on the same address, theirs are left alone. */
const OURS = /^(course-app:|courseify[:.]|cf-focus$)/;

let shared = false;
export const isShared = (): boolean => shared;

/** The tab's own store, which outlives a trip to Google but not the tab. Also reachable while shared. */
let tab: Storage | null = null;
export const tabStore = (): Storage => tab ?? sessionStorage;

export class MemoryStore implements Storage {
  private readonly items = new Map<string, string>();
  get length(): number {
    return this.items.size;
  }
  key(i: number): string | null {
    return [...this.items.keys()][i] ?? null;
  }
  getItem(key: string): string | null {
    return this.items.get(String(key)) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(String(key), String(value));
  }
  removeItem(key: string): void {
    this.items.delete(String(key));
  }
  clear(): void {
    this.items.clear();
  }
}

/** Notes for the way to Google and back: the page is loaded anew in between. */
export function expectShared(on: boolean): void {
  if (on) tabStore().setItem(NEXT, '1');
  else tabStore().removeItem(NEXT);
}

/** Back from Google: whether the sign-in was started as "shared computer". Counts once. */
export function takeExpected(): boolean {
  try {
    const on = sessionStorage.getItem(NEXT) === '1';
    sessionStorage.removeItem(NEXT);
    return on;
  } catch {
    return false;
  }
}

/** From here on nothing is written down. Must run before anything else reads or saves. */
export function becomeShared(): void {
  shared = true;
  try {
    tab = sessionStorage;
  } catch {
    /* blocked: there is nothing to come back from either */
  }
  for (const name of ['localStorage', 'sessionStorage'] as const) Object.defineProperty(window, name, { configurable: true, value: new MemoryStore() });
}

/** Loads the app anew, which drops everything a shared computer's tab held. */
export function leaveShared(): void {
  try {
    tabStore().setItem(LEFT, '1');
  } catch {
    /* the note about Google is not shown then */
  }
  history.replaceState(null, '', `${location.pathname}#/home`);
  location.reload();
}

/** True once, right after a shared computer was left. */
export function justLeft(): boolean {
  try {
    const left = sessionStorage.getItem(LEFT) === '1';
    sessionStorage.removeItem(LEFT);
    return left;
  } catch {
    return false;
  }
}

/** Removes what this app keeps in localStorage. */
export function forgetNotes(store: Storage = localStorage): void {
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i) ?? '');
  for (const key of keys) if (OURS.test(key)) store.removeItem(key);
}
