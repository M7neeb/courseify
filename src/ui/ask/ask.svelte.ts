// The side chat's state: one conversation, the keys and the answer that is coming in. All of it stays
// on this device; it is in no backup and in no sync.

import { ASK, askPiece, askProblem, askRequest, eventReader, keyFits, readAsk, tidyKey, turnsToKeep, type AskAbout, type AskPicture, type AskProblem, type AskProvider, type AskTurn } from '../../core/ask.ts';
import { storage } from '../../core/storage.ts';

/** This long without a sign of life and the answer is given up. */
const SILENCE = 90_000;

export const ask = $state({
  open: false,
  setup: false,
  loaded: false,
  provider: 'claude' as AskProvider,
  keys: {} as Partial<Record<AskProvider, string>>,
  models: {} as Partial<Record<AskProvider, string>>,
  turns: [] as AskTurn[],
  busy: false,
  /** What has come in of the answer so far. */
  live: '',
  problem: null as AskProblem | null,
  draft: '',
  picture: null as AskPicture | null,
  /** The question a learner tapped "Ask about this question" on. */
  picked: null as (() => AskAbout | null) | null,
  leaveOut: false,
  exams: 0
});

/** The questions on the page right now. */
export const shown = $state({ questions: [] as (() => AskAbout | null)[] });

export const modelOf = (p: AskProvider): string => ask.models[p] ?? ASK[p].models[0]!.id;

let reading: Promise<void> | undefined;
export const loadAsk = (): Promise<void> =>
  (reading ??= storage.getRecord('ask').then((raw) => {
    Object.assign(ask, readAsk(raw), { loaded: true });
  }));

const save = (): Promise<void> => storage.saveRecord('ask', { provider: ask.provider, keys: $state.snapshot(ask.keys), models: $state.snapshot(ask.models), turns: turnsToKeep($state.snapshot(ask.turns)) });

/** Runs while an exam is being written. Several can overlap, so they are counted. */
export function holdExam(): () => void {
  queueMicrotask(() => {
    ask.exams += 1;
    ask.open = false;
  });
  return () => queueMicrotask(() => (ask.exams -= 1));
}

export function openAsk(about: (() => AskAbout | null) | null = null): void {
  if (ask.exams > 0) return;
  ask.picked = about;
  ask.leaveOut = false;
  ask.setup = false;
  ask.open = true;
}

export async function setKey(raw: string): Promise<boolean> {
  const key = tidyKey(raw);
  if (!keyFits(ask.provider, key)) return false;
  ask.keys[ask.provider] = key;
  ask.problem = null;
  await save();
  return true;
}
export async function removeKey(): Promise<void> {
  delete ask.keys[ask.provider];
  await save();
}
export async function choose(change: { provider?: AskProvider; model?: string }): Promise<void> {
  if (change.provider) ask.provider = change.provider;
  if (change.model) ask.models[ask.provider] = change.model;
  ask.problem = null;
  await save();
}

let running: AbortController | null = null;
export const stopAsk = (): void => running?.abort('stop');

export async function newChat(): Promise<void> {
  running?.abort('new');
  ask.turns = [];
  ask.problem = null;
  ask.draft = '';
  ask.picture = null;
  await save();
}

export async function sendAsk(text: string, about: AskAbout | null): Promise<void> {
  if (ask.busy || (!text.trim() && !ask.picture)) return;
  ask.turns.push({ from: 'me', text: text.trim(), ...(about ? { about: about.label } : {}), ...(ask.picture ? { picture: $state.snapshot(ask.picture) } : {}) });
  ask.draft = '';
  ask.picture = null;
  await answer(about);
}

/** Asks for an answer to the last question: a new one, or once more after something went wrong. */
export async function answer(about: AskAbout | null): Promise<void> {
  const key = ask.keys[ask.provider];
  if (!key || ask.busy) return;
  if (ask.turns.at(-1)?.cut) ask.turns.pop();
  if (ask.turns.at(-1)?.from !== 'me') return;
  const run = (running = new AbortController());
  ask.busy = true;
  ask.live = '';
  ask.problem = null;
  let text = '';
  let cut = false;
  let over = false;
  let problem: AskProblem | null = null;
  let timer = 0;
  const alive = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => run.abort('silence'), SILENCE);
  };
  // Many small pieces a second: the page is drawn anew a few times a second only.
  let drawn = 0;
  const draw = () => {
    if (performance.now() - drawn < 80) return;
    drawn = performance.now();
    ask.live = text;
  };
  try {
    alive();
    void save();
    const { url, headers, body } = askRequest(ask.provider, key, modelOf(ask.provider), $state.snapshot(ask.turns), about);
    const reply = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: run.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!reply.ok) problem = askProblem(reply.status, await reply.json().catch(() => null));
    else {
      const reader = reply.body!.getReader();
      const decoder = new TextDecoder();
      const events = eventReader();
      for (;;) {
        const { done, value } = await reader.read();
        alive();
        for (const event of events(done ? '\n' : decoder.decode(value, { stream: true }))) {
          const piece = askPiece(event);
          if (piece.text) text += piece.text;
          if (piece.end) over = true;
          if (piece.end === 'cut') cut = true;
          if (piece.problem) problem = piece.problem;
        }
        draw();
        if (done) break;
      }
      if (!over && !problem) {
        cut = true;
        if (!text) problem = 'stopped';
      }
    }
  } catch {
    if (run.signal.reason === 'new') return;
    cut = true;
    if (run.signal.reason === 'silence') problem = 'stopped';
    else if (!run.signal.aborted) problem = 'offline';
  } finally {
    clearTimeout(timer);
    if (running === run) {
      running = null;
      ask.busy = false;
      ask.live = '';
    }
  }
  if (text.trim()) ask.turns.push({ from: 'ai', text, ...(cut || problem ? { cut: true } : {}) });
  ask.problem = problem;
  await save();
}
