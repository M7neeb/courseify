// The learner's marked formulas, kept with the settings.

import { app, updateSettings } from '../../core/state.svelte.ts';

export const isStarred = (id: string): boolean => app.settings.formulaStars.includes(id);

export function toggleStar(id: string): void {
  const now = app.settings.formulaStars;
  void updateSettings({ formulaStars: now.includes(id) ? now.filter((x) => x !== id) : [...now, id] });
}
