<script lang="ts">
  // A week as a timetable: every lesson as tall as it is long, in the colour of its subject.
  import { hoursAround, place, placeIn } from '../../core/schoolNow.ts';
  import { timeOf } from '../../core/school/text.ts';
  import { holidayOn } from '../../core/schoolStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { lines, longDay, shortWeekday, type DayInfo } from '../calendar/day.ts';
  import { blocksOf } from './blocks.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `lessonsOnly` for the timetable; the calendar also shows dates and learning. */
  let { days, today, picked = '', lessonsOnly = false, onDay }: { days: DayInfo[]; today: string; picked?: string; lessonsOnly?: boolean; onDay?: (day: string) => void } = $props();

  const all = $derived(days.map((info) => ({ info, blocks: blocksOf(info, today, clock.now).filter((b) => !lessonsOnly || b.kind === 'lesson'), whole: lessonsOnly ? [] : lines(info).filter((l) => l.kind !== 'school' && l.kind !== 'study' && !(l.time && !l.open)) })));
  // Free weekends are left out.
  const shown = $derived(all.filter(({ info, blocks, whole }, i) => i < 5 || blocks.length > 0 || whole.length > 0 || info.day === picked));
  const hours = $derived(hoursAround(all.flatMap((d) => d.blocks)));
  const rows = $derived(Array.from({ length: hours[1] - hours[0] }, (_, i) => hours[0] + i));
  const time = $derived(timeOf(new Date(clock.now)));
</script>

<div class="cf-week" style="--days: {shown.length}; --hours: {hours[1] - hours[0]}" data-testid="week-grid">
  <div class="cf-week-hours" aria-hidden="true">{#each rows as h (h)}<span>{h}</span>{/each}</div>
  {#each shown as { info, blocks, whole } (info.day)}
    {@const holiday = holidayOn(info.day)}
    <section class="cf-week-day" class:today={info.day === today} class:picked={info.day === picked} class:past={info.day < today} aria-label={longDay(info.day)}>
      <svelte:element this={onDay ? 'button' : 'div'} class="cf-week-head" type={onDay ? 'button' : undefined} role={onDay ? 'button' : undefined} data-day={info.day} aria-pressed={onDay ? info.day === picked : undefined} aria-label={longDay(info.day)} onclick={() => onDay?.(info.day)}>
        <span class="cf-cal-weekday">{shortWeekday(info.day)}</span><span class="cf-cal-number">{Number(info.day.slice(8))}</span>
      </svelte:element>
      {#if !lessonsOnly}<ul class="cf-week-whole">{#each whole as l (l.kind + l.key)}<li class={l.kind} class:done={l.done}>{l.text}</li>{/each}</ul>{/if}
      <ol class="cf-week-lane">
        {#if holiday && blocks.every((b) => b.kind !== 'lesson')}<li class="cf-week-holiday"><span>{holiday.title}</span></li>{/if}
        {#each place(blocks, hours) as { item, from, size, lane, lanes } (item.key)}
          <li class="cf-block is-{item.kind} {item.state ?? ''}" style="{item.color}; top: {from}%; height: {size}%; left: {(lane / lanes) * 100}%; width: {100 / lanes}%">
            <span class="cf-block-title"><span class="cf-block-long">{item.title.replace(/\//g, '/\u200b')}</span><span class="cf-block-short" aria-hidden="true">{item.short}</span></span>
            <span class="cf-block-time">{item.start}<span class="sr-only"> {t('timetable.until')} {item.end}</span></span>
            {#if item.state}<span class="cf-block-state">{t(`times.${item.state}`)}</span>{/if}
            {#if item.sub}<span class="cf-block-sub">{item.sub}</span>{/if}
          </li>
        {/each}
        {#if info.day === today && placeIn(time, hours) > 0 && placeIn(time, hours) < 100}<li class="cf-week-now" aria-hidden="true" style:top="{placeIn(time, hours)}%"></li>{/if}
      </ol>
    </section>
  {/each}
</div>
