// How other people scored, worked out from the answer files openpsychometrics.org publishes. Each
// row gives, for every possible total, how many of 100 people had a lower one (half of those with
// the same total count as lower). The people came to a website by themselves, so they are not a
// sample of everyone. scripts/test-norms.py makes these rows.

import type { Trait } from './personality.ts';
import type { Area } from './interests.ts';

/** 602,401 people, 2016 to 2018. Totals 10 to 50. */
export const TRAIT_NORMS: Record<Trait, readonly number[]> = {
  extraversion: [0, 1, 2, 3, 4, 6, 8, 10, 12, 15, 18, 21, 24, 28, 31, 35, 39, 42, 46, 50, 54, 58, 62, 65, 69, 72, 75, 78, 81, 84, 87, 89, 91, 93, 94, 96, 97, 98, 99, 99, 100],
  agreeableness: [0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 3, 4, 5, 6, 8, 9, 11, 13, 15, 18, 21, 24, 28, 32, 37, 42, 47, 53, 58, 64, 70, 75, 80, 84, 88, 92, 95, 97, 99],
  conscientiousness: [0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 4, 5, 7, 8, 11, 14, 17, 20, 24, 28, 33, 38, 43, 48, 53, 58, 62, 67, 72, 76, 80, 83, 87, 89, 92, 94, 96, 97, 98, 99, 100],
  stability: [0, 1, 1, 2, 3, 5, 6, 8, 10, 13, 16, 19, 22, 26, 30, 33, 38, 42, 46, 50, 54, 58, 62, 66, 70, 74, 77, 80, 83, 86, 88, 90, 92, 94, 95, 96, 97, 98, 99, 99, 100],
  openness: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 6, 8, 10, 13, 16, 19, 23, 28, 33, 39, 45, 51, 57, 63, 69, 75, 80, 85, 89, 93, 96, 99]
};

/** 89,870 people aged 16 and over, 2015 to 2018. Totals 8 to 40. */
export const AREA_NORMS: Record<Area, readonly number[]> = {
  practical: [6, 14, 20, 26, 32, 37, 43, 47, 52, 57, 62, 66, 70, 74, 78, 81, 84, 87, 89, 91, 93, 94, 96, 97, 97, 98, 99, 99, 99, 100, 100, 100, 100],
  research: [1, 3, 5, 7, 9, 11, 13, 15, 18, 21, 24, 27, 31, 34, 38, 42, 46, 50, 54, 58, 63, 67, 71, 76, 80, 84, 87, 89, 92, 94, 96, 98, 99],
  creative: [2, 4, 6, 8, 10, 13, 15, 18, 21, 24, 27, 31, 34, 38, 42, 46, 50, 55, 59, 64, 68, 72, 76, 80, 84, 87, 90, 93, 95, 97, 98, 99, 100],
  social: [0, 1, 2, 2, 4, 5, 6, 8, 9, 11, 14, 16, 19, 22, 26, 30, 34, 39, 44, 49, 55, 60, 66, 71, 76, 81, 85, 89, 92, 94, 97, 98, 99],
  business: [2, 5, 7, 10, 14, 17, 21, 25, 29, 34, 39, 44, 49, 54, 60, 65, 69, 74, 78, 82, 86, 89, 91, 93, 95, 96, 97, 98, 99, 99, 99, 100, 100],
  office: [4, 9, 13, 18, 22, 26, 30, 34, 39, 43, 48, 52, 57, 61, 65, 69, 73, 77, 80, 83, 85, 88, 90, 92, 94, 95, 96, 97, 98, 98, 99, 99, 100]
};
