import type { MarkScale } from '../../core/grades.ts';
import { app } from '../../core/state.svelte.ts';
import { t } from '../../i18n/i18n.ts';

export const number = (n: number): string => n.toLocaleString(app.settings.uiLanguage, { maximumFractionDigits: 2 });
export const withUnit = (n: number, scale: MarkScale): string => (scale === 'marks' ? number(n) : t(`grades.value.${scale}`, { n: number(n) }));
export const markDay = (date: string): string => new Date(`${date}T12:00:00`).toLocaleDateString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
