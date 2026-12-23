<script lang="ts">
  // What a day holds, as small labels in the colour of their subject: filled for a test, outlined for
  // homework, grey for anything else. Where there is no room only the short form of the subject shows.
  import { holidayOn } from '../../core/schoolStore.svelte.ts';
  import { shortSubject, subjectColor } from '../subjects/color.svelte.ts';
  import { changeText, lines, type DayInfo, type Line } from './day.ts';
  import { layerOf, shows } from './layers.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `barred`: entries that run through the week as a bar. `filter`: only what the calendar is set to show. `changes`: also what is different at school. */
  let { info, max = 3, filter = false, changes = false, barred }: { info: DayInfo; max?: number; filter?: boolean; changes?: boolean; barred?: ReadonlySet<string> } = $props();
  /** Holidays are named on their first day and on Mondays, not on every one. */
  const all = $derived.by(() => {
    const holiday = holidayOn(info.day);
    const named = !holiday || holiday.day === info.day || new Date(`${info.day}T12:00:00`).getDay() === 1;
    return lines(info).filter((l) => l.kind !== 'school' && l.kind !== 'study' && !barred?.has(l.key) && (!filter || shows(layerOf(l))) && (named || !l.key.endsWith(holiday!.id)));
  });
  const change = $derived((changes || (filter && shows('school'))) && info.change ? changeText(info.change, shortSubject) : '');
  const away = $derived(filter && shows('school') && info.away.length > 0);
  const room = $derived(max - (change ? 1 : 0) - (away ? 1 : 0));
  const shown = $derived(all.slice(0, all.length > room ? room - 1 : room));
  const short = (l: Line) => (l.subject ? shortSubject(l.subject) : l.name);
</script>

<span class="cf-daychips">
  {#if change}<span class="cf-daychip change"><span class="cf-daychip-short">{change}</span></span>{/if}
  {#if away}<span class="cf-daychip change away"><span class="cf-daychip-short">{t('calendar.away')}</span></span>{/if}
  {#each shown as l (l.kind + l.key)}
    <span class="cf-daychip {l.kind}" class:done={l.done} style={l.subject ? subjectColor(l.subject) : ''}><span class="cf-daychip-short">{short(l)}</span>{#if l.name !== short(l)}<span class="cf-daychip-long">{l.name}</span>{/if}</span>
  {/each}
  {#if all.length > shown.length}<span class="cf-daychip-more">+{all.length - shown.length}</span>{/if}
</span>
