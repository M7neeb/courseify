import { dayAfter } from '../../core/homework.ts';
import { app } from '../../core/state.svelte.ts';
import { t } from '../../i18n/i18n.ts';

export const dateText = (day: string): string =>
  new Date(`${day}T12:00:00`).toLocaleDateString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** "Today", "Tomorrow", "since Mon, 14 Dec" for a late one, else "Wed, 23 Dec". */
export function dayName(day: string, today: string): string {
  if (day === today) return t('homework.today');
  if (day === dayAfter(today)) return t('homework.tomorrow');
  return day < today ? t('homework.since', { date: dateText(day) }) : dateText(day);
}
