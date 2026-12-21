// Wording for IQ numbers and dates on the Tests pages.

import { t } from '../../i18n/i18n.ts';
import { app } from '../../core/state.svelte.ts';
import { IQ_CEILING, IQ_FLOOR } from '../../core/iq/score.ts';
import type { IqDisplay } from '../../core/iq/types.ts';

/** The IQ as shown: the number, or "above 140" / "below 70" outside the range the test measures. */
export function iqText(d: IqDisplay): string {
  if (d.iq > IQ_CEILING) return t('tests.iq.above', { n: IQ_CEILING });
  if (d.iq < IQ_FLOOR) return t('tests.iq.below', { n: IQ_FLOOR });
  return String(d.iq);
}

export function dateText(iso: string): string {
  return new Date(iso).toLocaleDateString(app.settings.uiLanguage, { day: 'numeric', month: 'long', year: 'numeric' });
}

/** "About 112", or "above 140" / "below 70" where the test can't be exact. */
export function scoreText(d: IqDisplay): string {
  return d.iq > IQ_CEILING || d.iq < IQ_FLOOR ? iqText(d) : t('tests.result.aboutIq', { iq: d.iq });
}

/** The range, cut off at the edges the test measures. */
export function rangeText(d: IqDisplay): string {
  if (d.high > IQ_CEILING && d.low >= IQ_FLOOR) return t('tests.result.rangeUp', { low: d.low });
  if (d.low < IQ_FLOOR && d.high <= IQ_CEILING) return t('tests.result.rangeDown', { high: d.high });
  return t('tests.result.range', { low: Math.max(d.low, IQ_FLOOR - 15), high: Math.min(d.high, IQ_CEILING + 15) });
}
