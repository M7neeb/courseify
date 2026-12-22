// What each test on the Tests page is made of. They all run on the same engine and the same bank.

import type { FormCounts } from './form.ts';
import type { SpanKind } from './memory.ts';
import { TEST_IDS, type TestId } from '../types.ts';
import type { IqPart } from './types.ts';

export type { TestId };

export interface TestPlan {
  order: IqPart[];
  counts: FormCounts;
  spans: SpanKind[];
  /** Rough minutes per part, for the page before it. */
  minutes: Partial<Record<IqPart, number>>;
}

export const PLANS: Record<TestId, TestPlan> = {
  iq: {
    order: ['reasoning', 'numbers', 'spatial', 'memory', 'words'],
    counts: {
      reasoning: { grid: 5, steps: 5, overlay: 5 },
      numbers: { series: 5, balance: 5, numberGrid: 5 },
      spatial: { rotation: 5, cubeNet: 5, fold: 5 },
      words: { analogy: 8, vocab: 7 }
    },
    spans: ['digitForward', 'digitSpan', 'spatialSpan', 'letterNumber'],
    minutes: { reasoning: 12, numbers: 12, spatial: 12, memory: 12, words: 8 }
  },
  short: {
    order: ['reasoning', 'numbers', 'spatial', 'words'],
    counts: { reasoning: { grid: 3, steps: 2 }, numbers: { series: 2, numberGrid: 2 }, spatial: { rotation: 2, cubeNet: 2 }, words: { analogy: 2, vocab: 1 } },
    spans: [],
    minutes: { reasoning: 5, numbers: 4, spatial: 4, words: 2 }
  },
  figures: { order: ['reasoning'], counts: { reasoning: { grid: 6, steps: 5, overlay: 5, odd: 2 } }, spans: [], minutes: { reasoning: 15 } },
  spatial: { order: ['spatial'], counts: { spatial: { rotation: 6, cubeNet: 6, fold: 6 } }, spans: [], minutes: { spatial: 15 } },
  memory: { order: ['memory'], counts: {}, spans: ['digitForward', 'digitSpan', 'spatialSpan', 'letterNumber'], minutes: { memory: 12 } }
};

/** In the order the Tests page shows them. */
export const TEST_LIST: readonly TestId[] = TEST_IDS;
