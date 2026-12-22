// "How sure are you?": two-way questions, each with how sure the learner is. Someone who judges
// themselves well is right in 7 of 10 answers they were 70 % sure of.

import { FACTS, type Fact } from './facts.ts';

export const SURE_QUESTIONS = 30;
/** With two answers, a plain guess is 50 %. */
export const SURE_LEVELS = [50, 60, 70, 80, 90, 100] as const;

export interface SureAnswer {
  q: string;
  sure: number;
  right: boolean;
}
export interface SureRun {
  id: string;
  at: string;
  answers: SureAnswer[];
}
export interface Asked extends Fact {
  rightFirst: boolean;
}

function shuffle<T>(list: T[], rng: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** New questions first, then the ones asked longest ago. */
export function pickFacts(runs: readonly SureRun[], rng: () => number): Asked[] {
  const last = new Map<string, string>();
  for (const run of runs) for (const a of run.answers) if (run.at > (last.get(a.q) ?? '')) last.set(a.q, run.at);
  const order = shuffle([...FACTS], rng).sort((a, b) => (last.get(a.id) ?? '').localeCompare(last.get(b.id) ?? ''));
  return shuffle(order.slice(0, SURE_QUESTIONS), rng).map((f) => ({ ...f, rightFirst: rng() < 0.5 }));
}

export interface SureSummary {
  count: number;
  /** Both in percent. */
  sure: number;
  right: number;
  /** 'unclear': a gap worth a second look, but chance could make it. */
  verdict: 'over' | 'under' | 'fits' | 'unclear';
  levels: { sure: number; right: number; count: number }[];
}

export function summary(answers: readonly SureAnswer[]): SureSummary {
  const count = answers.length;
  const right = answers.filter((a) => a.right).length;
  const expected = answers.reduce((n, a) => n + a.sure / 100, 0);
  // How far the count of right answers strays by chance when every "70 %" really is 70 %. A "100 %"
  // is taken as 99, or a single slip would already count as proof.
  const spread = Math.sqrt(answers.reduce((n, a) => n + Math.min(0.99, a.sure / 100) * (1 - Math.min(0.99, a.sure / 100)), 0));
  const gap = expected - right;
  const clear = count > 0 && Math.abs(gap) > 1.65 * spread && Math.abs(gap) / count >= 0.05;
  return {
    count,
    sure: count ? Math.round((100 * expected) / count) : 0,
    right: count ? Math.round((100 * right) / count) : 0,
    verdict: !clear ? (Math.abs(gap) / count >= 0.08 ? 'unclear' : 'fits') : gap > 0 ? 'over' : 'under',
    levels: SURE_LEVELS.flatMap((sure) => {
      const at = answers.filter((a) => a.sure === sure);
      return at.length ? [{ sure, right: at.filter((a) => a.right).length, count: at.length }] : [];
    })
  };
}
