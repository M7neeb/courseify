// What the learner wants to see in the calendar: school, tests, homework, dates, learning.

import type { Span } from '../../core/calendarGrid.ts';
import { isHoliday } from '../../core/schoolStore.svelte.ts';
import { app, updateSettings } from '../../core/state.svelte.ts';
import { CALENDAR_LAYERS } from '../../core/settings.ts';
import type { CalendarLayer } from '../../core/types.ts';
import type { DayInfo, Line } from './day.ts';

export const shows = (layer: CalendarLayer): boolean => !app.settings.calendarHide.includes(layer);

export function toggleLayer(layer: CalendarLayer): void {
  const hide = CALENDAR_LAYERS.filter((x) => (x === layer ? shows(x) : !shows(x)));
  void updateSettings({ calendarHide: hide });
}

const eventLayer = (id: string): CalendarLayer => (isHoliday({ id }) ? 'school' : 'events');
const LAYER = { test: 'tests', homework: 'homework', school: 'school', study: 'study' } as const;
export const layerOf = (l: Line): CalendarLayer => (l.kind === 'event' ? eventLayer(l.key) : LAYER[l.kind]);

/** Holidays and everything else that lasts longer than a day; `all` also what the calendar is set to hide. */
export function spansOf(days: readonly DayInfo[], all = false): Span[] {
  const out = new Map<string, Span>();
  for (const { event, first, last } of days.flatMap((d) => d.events)) {
    if (first !== last && (all || shows(eventLayer(event.id)))) out.set(`${event.id} ${first}`, { id: event.id, title: event.title, first, last });
  }
  return [...out.values()];
}
