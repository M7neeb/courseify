// Shared shapes for the IQ test: the frozen puzzle bank, answers, and what a score looks like.

export type IqPart = 'reasoning' | 'numbers' | 'spatial' | 'memory' | 'words';

export type ItemType =
  | 'grid'
  | 'odd'
  | 'series'
  | 'balance'
  | 'rotation'
  | 'cubeNet'
  | 'overlay'
  | 'steps'
  | 'numberGrid'
  | 'fold'
  | 'analogy'
  | 'vocab'
  | 'digitSpan'
  | 'spatialSpan'
  | 'digitForward'
  | 'letterNumber';

/** 3PL item parameters: discrimination, difficulty, guessing floor. */
export interface IrtParams {
  a: number;
  b: number;
  c: number;
}

export interface BankItem {
  id: string;
  part: IqPart;
  type: ItemType;
  lang?: 'en' | 'de';
  practice?: true;
  /** The rule combination the puzzle was built from; practice puzzles never share one with a scored puzzle. */
  template: string;
  spec: unknown;
  options: unknown[];
  /** The answer index, encoded (see key.ts). */
  key: string;
  irt: IrtParams;
  reviewed?: true;
}

export interface Response {
  itemId: string;
  correct: boolean;
  ms: number;
  skipped?: true;
  timedOut?: true;
}

export interface AbilityEstimate {
  theta: number;
  se: number;
}

export type IqLabel = 'extremelyHigh' | 'veryHigh' | 'highAverage' | 'average' | 'lowAverage' | 'veryLow' | 'belowRange';

export interface IqDisplay {
  iq: number;
  low: number;
  high: number;
  /** What the page prints: the number, or "above 140" / "below 70" at the ends. */
  shown: string;
  percentile: number;
  label: IqLabel;
}
