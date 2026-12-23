import { app } from '../../core/state.svelte.ts';
import { t } from '../../i18n/i18n.ts';

/** "just now", "5 minutes ago", "yesterday" */
export function ago(at: string | undefined, now: number): string {
  if (!at) return '';
  const minutes = Math.max(0, Math.round((now - Date.parse(at)) / 60_000));
  if (minutes < 2) return t('school.now');
  const words = new Intl.RelativeTimeFormat(app.settings.uiLanguage, { numeric: 'auto' });
  if (minutes < 60) return words.format(-minutes, 'minute');
  return minutes < 1440 ? words.format(-Math.round(minutes / 60), 'hour') : words.format(-Math.round(minutes / 1440), 'day');
}
