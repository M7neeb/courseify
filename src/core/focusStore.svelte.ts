// The running focus timer. Kept in localStorage, so it is there again after a reload and in a
// second tab; the minutes go into the day's activity.

import { dayKey } from './activity.ts';
import { endOf, leftMs, minutesToKeep, readRun, type FocusRun, type FocusStep } from './focus.ts';
import { recordFocus } from './state.svelte.ts';

const KEY = 'cf-focus';

export const focus = $state({
  run: null as FocusRun | null,
  left: 0,
  /** What the next run is for; stays picked for the one after the break. */
  subject: '',
  /** What just ran out while the app was open or closed, for the timer page. */
  ended: null as { kind: FocusRun['kind']; kept: number; step?: FocusStep } | null
});

// False when the browser blocks storage; then there is no other tab to share the timer with.
let shared = true;
let ticker: ReturnType<typeof setInterval> | undefined;
let onEnd: (kind: FocusRun['kind']) => void = () => {};

function load(): FocusRun | null {
  try {
    return readRun(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return null;
  }
}

function store(run: FocusRun | null) {
  try {
    if (run) localStorage.setItem(KEY, JSON.stringify(run));
    else localStorage.removeItem(KEY);
  } catch {
    shared = false;
    // Storage blocked: the timer still runs until the page is closed.
  }
}

function show(run: FocusRun | null) {
  focus.run = run;
  clearInterval(ticker);
  if (!run) return;
  focus.left = leftMs(run, Date.now());
  ticker = setInterval(check, 250);
}

function check() {
  const run = focus.run;
  if (!run) return;
  focus.left = leftMs(run, Date.now());
  if (Date.now() >= endOf(run)) finish(run, endOf(run));
}

function finish(run: FocusRun, at: number) {
  // With two tabs open only the one that still finds the run saves its minutes.
  const mine = !shared || load()?.startedAt === run.startedAt;
  store(null);
  show(null);
  const kept = minutesToKeep(run, at);
  if (mine && kept > 0) void recordFocus(dayKey(new Date(at)), kept, run);
  // Only worth asking how it went when something was studied.
  focus.ended = { kind: run.kind, kept, ...(run.step && (kept > 0 || at === endOf(run)) ? { step: run.step } : {}) };
  if (mine && at === endOf(run)) onEnd(run.kind);
}

export function startFocus(minutes: number, kind: FocusRun['kind'] = 'work', step?: FocusStep): void {
  const run: FocusRun = { startedAt: Date.now(), minutes, kind, ...(kind === 'work' && focus.subject ? { subject: focus.subject } : {}), ...(step ? { step } : {}) };
  focus.ended = null;
  store(run);
  show(run);
}

export function stopFocus(): void {
  if (focus.run) finish(focus.run, Math.min(Date.now(), endOf(focus.run)));
}

/** Picks up a timer from before a reload. Call once the day's activity is loaded. */
export function resumeFocus(ended: (kind: FocusRun['kind']) => void): () => void {
  onEnd = ended;
  show(load());
  check();
  // Started or stopped in another tab.
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) show(load());
  };
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('storage', onStorage);
    clearInterval(ticker);
  };
}
