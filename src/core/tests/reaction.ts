// The reaction test. First: tap as soon as the dot shows. Then: tap the side it shows on. The
// middle value of each round is the result, so one slow moment does not spoil it.

export const SIMPLE_TRIES = 15;
export const SIDE_TRIES = 20;
/** Nobody sees and answers faster than this; such a tap was a guess and the try is repeated. */
export const TOO_EARLY_MS = 110;

export interface ReactionRun {
  id: string;
  at: string;
  /** Middle time of the first round, in milliseconds. */
  simple: number;
  /** Middle time of the right answers in the second round. */
  side: number;
  /** Wrong sides in the second round. */
  wrong: number;
}

/** 1,469 adults of 18 to 65 in a lab, first round only (Woods and others 2015). */
export const REACTION_STUDY = { mean: 231, sd: 28, people: 1469 };

/** The wait before the dot, different every time so it can't be timed. */
export const waitMs = (rng: () => number): number => Math.round(1200 + rng() * 2300);

/** Which side each try uses: both equally often, never more than three times in a row. */
export function sides(count: number, rng: () => number): ('left' | 'right')[] {
  const out: ('left' | 'right')[] = [];
  const left = { left: Math.ceil(count / 2), right: Math.floor(count / 2) };
  while (out.length < count) {
    const last = out.slice(-3);
    const stuck = last.length === 3 && last.every((s) => s === last[0]) ? last[0] : undefined;
    const options = (['left', 'right'] as const).filter((s) => left[s] > 0 && s !== stuck);
    if (options.length === 0) {
      // Only the blocked side is left over: begin again.
      out.length = 0;
      left.left = Math.ceil(count / 2);
      left.right = Math.floor(count / 2);
      continue;
    }
    const total = options.reduce((n, s) => n + left[s], 0);
    const side = options.length === 1 || rng() * total < left[options[0]!] ? options[0]! : options[1]!;
    out.push(side);
    left[side] -= 1;
  }
  return out;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return Math.round(v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2);
}

export function bestReaction(runs: readonly ReactionRun[]): ReactionRun | undefined {
  return runs.reduce<ReactionRun | undefined>((best, r) => (!best || r.simple < best.simple ? r : best), undefined);
}
