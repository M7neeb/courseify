// Which screens belong to the Games area. They share the dark board-game look, so App.svelte marks
// the page while one of them is open.
import type { Route } from './types.ts';

export function isGamesRoute(route: Route): boolean {
  return route.name === 'games' || route.name === 'play' || route.name === 'leaderboard' || route.name === 'gamer';
}

/** Board screens bring their own bottom bar on phones, so the app's tab bar steps aside. */
export function hidesTabBar(route: Route): boolean {
  // A running IQ test keeps the screen to the puzzle.
  if (route.name === 'tests') return route.view === 'run';
  return route.name === 'play' && (route.view === 'game' || route.view === 'review' || route.view === 'endgame' || (route.view === 'friend' && !!route.id));
}

/** The tab bar's tab for a route: every Games screen lights up Games, the timetable is part of the calendar, other pages light nothing. */
export function currentTab(route: Route): string | undefined {
  if (isGamesRoute(route)) return 'games';
  if (route.name === 'timetable') return 'calendar';
  if (route.name === 'session') return 'home';
  return route.name;
}

/** Today's daily puzzle is still open, so the Games tab carries a dot. */
export function dailyWaiting(daily: Record<string, 'solved' | 'failed'> | undefined, today: string): boolean {
  return !daily?.[today];
}
