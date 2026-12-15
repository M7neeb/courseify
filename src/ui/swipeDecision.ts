export type SwipeDecision = 'back' | 'stay';

/** What letting go does, from how far and how fast the finger moved. */
export function swipeDecision(dx: number, ms: number, width: number): SwipeDecision {
  if (dx <= 0) return 'stay';
  if (dx > width / 3) return 'back';
  return dx > 40 && dx / Math.max(ms, 1) > 0.5 ? 'back' : 'stay';
}
