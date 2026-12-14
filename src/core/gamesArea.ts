// Which screens belong to the Games area. They share the dark board-game look, so App.svelte marks
// the page while one of them is open.
import type { Route } from './types.ts';

export function isGamesRoute(route: Route): boolean {
  return route.name === 'games' || route.name === 'play' || route.name === 'leaderboard' || route.name === 'gamer';
}

/** Board screens bring their own bottom bar on phones, so the app's tab bar steps aside. */
export function hidesTabBar(route: Route): boolean {
  return route.name === 'play' && (route.view === 'game' || route.view === 'review' || route.view === 'endgame' || (route.view === 'friend' && !!route.id));
}
