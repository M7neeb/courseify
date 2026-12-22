<script lang="ts">
  // What a day holds, as small labels in the colour of their subject: filled for a test, outlined for
  // homework, grey for anything else. Where there is no room only the short form of the subject shows.
  import { holidayOn } from '../../core/schoolStore.svelte.ts';
  import { shortSubject, subjectColor } from '../subjects/color.svelte.ts';
  import { lines, type DayInfo, type Line } from './day.ts';

  let { info, max = 3 }: { info: DayInfo; max?: number } = $props();
  /** Holidays are named on their first day and on Mondays, not on every one. */
  const all = $derived.by(() => {
    const holiday = holidayOn(info.day);
    const named = !holiday || holiday.day === info.day || new Date(`${info.day}T12:00:00`).getDay() === 1;
    return lines(info).filter((l) => l.kind !== 'school' && l.kind !== 'study' && (named || !l.key.endsWith(holiday!.id)));
  });
  const shown = $derived(all.slice(0, all.length > max ? max - 1 : max));
  const short = (l: Line) => (l.subject ? shortSubject(l.subject) : l.name);
</script>

<span class="cf-daychips">
  {#each shown as l (l.kind + l.key)}
    <span class="cf-daychip {l.kind}" class:done={l.done} style={l.subject ? subjectColor(l.subject) : ''}><span class="cf-daychip-short">{short(l)}</span>{#if l.name !== short(l)}<span class="cf-daychip-long">{l.name}</span>{/if}</span>
  {/each}
  {#if all.length > shown.length}<span class="cf-daychip-more">+{all.length - shown.length}</span>{/if}
</span>
