import type { Question } from './types.ts';

/** One stop in a video clip: playback pauses at `at` seconds and these questions are asked. */
export interface Checkpoint {
  /** Seconds into the clip; Infinity for questions asked once the clip has ended. */
  at: number;
  questions: Question[];
}

/**
 * Playback moves on by a fraction of a second per frame. A jump bigger than this between two
 * readings is the learner seeking, and seeking past a stop does not trigger it.
 */
export const MAX_PLAY_STEP = 1.5;

/** The clip a video block plays from the app itself: a relative path inside the app, or https. */
export function clipSource(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const src = value.trim();
  if (/^https:\/\/[^\s]+$/i.test(src)) return src;
  // Relative to the app, never above it: "videos/et/m3-l2.mp4".
  if (/^[A-Za-z0-9_-][A-Za-z0-9_./-]*\.(mp4|webm|m4v)$/i.test(src) && !src.split('/').includes('..')) return src;
  return null;
}

/** A still shown before the clip plays: a picture inside the app, or https. */
export function posterSource(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const src = value.trim();
  if (/^https:\/\/[^\s]+$/i.test(src)) return src;
  if (/^[A-Za-z0-9_-][A-Za-z0-9_./-]*\.(jpe?g|png|webp)$/i.test(src) && !src.split('/').includes('..')) return src;
  return null;
}

/** Subtitles for a clip: a .vtt file inside the app, or https. */
export function captionSource(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const src = value.trim();
  if (/^https:\/\/[^\s]+$/i.test(src)) return src;
  if (/^[A-Za-z0-9_-][A-Za-z0-9_./-]*\.vtt$/i.test(src) && !src.split('/').includes('..')) return src;
  return null;
}

/** The speeds the player offers. */
export const RATES = [1, 1.25, 1.5] as const;

function stopOf(question: Question): number {
  const at = (question as { at?: unknown }).at;
  return typeof at === 'number' && Number.isFinite(at) && at >= 0 ? at : Infinity;
}

/** The block's questions grouped into stops, in playback order. Questions without `at` come last. */
export function checkpointsOf(questions: Question[]): Checkpoint[] {
  const byStop = new Map<number, Question[]>();
  for (const question of questions) {
    const at = stopOf(question);
    const key = Number.isFinite(at) ? Math.round(at * 10) / 10 : Infinity;
    const list = byStop.get(key);
    if (list) list.push(question);
    else byStop.set(key, [question]);
  }
  return [...byStop.entries()].sort((a, b) => a[0] - b[0]).map(([at, qs]) => ({ at, questions: qs }));
}

/**
 * The first open stop that normal playback just passed, going from `from` to `to` seconds.
 * A seek (a backwards move or a big jump) never stops the video.
 */
export function passedCheckpoint(checkpoints: Checkpoint[], from: number, to: number, isDone: (cp: Checkpoint) => boolean): Checkpoint | undefined {
  const step = to - from;
  if (!(step > 0) || step > MAX_PLAY_STEP) return undefined;
  return checkpoints.find((cp) => Number.isFinite(cp.at) && cp.at > from && cp.at <= to && !isDone(cp));
}

/** The first open stop due when the clip ends: one with no time, or one in its last moments. */
export function endCheckpoint(checkpoints: Checkpoint[], duration: number, isDone: (cp: Checkpoint) => boolean): Checkpoint | undefined {
  return checkpoints.find((cp) => (!Number.isFinite(cp.at) || cp.at >= duration - MAX_PLAY_STEP) && !isDone(cp));
}

/** 75 -> "1:15". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Rewound a little on return, so the sentence that was cut off is heard again. */
export const RESUME_REWIND = 3;

/**
 * Where a clip picks up when it is opened again: a little before where it was left, or the
 * start when it was left at the very end (watching it again is the only reason to be back).
 */
export function resumeTime(saved: number | undefined, duration: number): number {
  if (saved === undefined || !Number.isFinite(saved) || saved <= RESUME_REWIND) return 0;
  if (Number.isFinite(duration) && duration > 0 && saved >= duration - RESUME_REWIND) return 0;
  return saved - RESUME_REWIND;
}
