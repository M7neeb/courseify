import type { Route } from './types.ts';

// How a page change moves: deeper into a course slides forward, back out slides back, and
// moving between pages at the same level just crossfades.

export type NavDirection = 'forward' | 'back' | 'same';

function depth(route: Route): number {
  switch (route.name) {
    case 'player':
    case 'exercise':
    case 'exam':
    case 'challenge':
    case 'cards':
      return 2;
    case 'unit':
    case 'sheet':
      return 1;
    case 'homework':
      return route.scope ? 2 : route.plan ? 1 : 0;
    case 'subjects':
      return route.key ? 1 : 0;
    case 'settings':
      return route.courseId || route.section ? 1 : 0;
    default:
      return 0;
  }
}

export function navDirection(from: Route, to: Route): NavDirection {
  const a = depth(from);
  const b = depth(to);
  return b > a ? 'forward' : b < a ? 'back' : 'same';
}

/** The shared name that lets a course title fly from a list into the course page. */
export function courseTransitionName(courseId: string): string {
  return 'course-' + courseId.replace(/[^a-zA-Z0-9_-]/g, '_');
}
