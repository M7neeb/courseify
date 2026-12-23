<script lang="ts">
  // A week as a timetable: every lesson as tall as it is long, in the colour of its subject.
  import { barsIn } from '../../core/calendarGrid.ts';
  import { hoursAround, place, placeIn } from '../../core/schoolNow.ts';
  import { timeOf } from '../../core/school/text.ts';
  import { holidayOn } from '../../core/schoolStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import Bars from '../calendar/Bars.svelte';
  import { longDay, shortWeekday, type DayInfo } from '../calendar/day.ts';
  import DayChips from '../calendar/DayChips.svelte';
  import { shows, spansOf } from '../calendar/layers.ts';
  import { blocksOf, joinWork, type Block } from './blocks.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `lessonsOnly` for the timetable; the calendar also shows dates and learning. */
  let { days, today, picked = '', lessonsOnly = false, onDay, onBlock, onTime }: { days: DayInfo[]; today: string; picked?: string; lessonsOnly?: boolean; onDay?: (day: string) => void; onBlock?: (block: Block, info: DayInfo) => void; onTime?: (day: string, time: string) => void } = $props();

  const LAYER = { lesson: 'school', event: 'events', work: 'study' } as const;
  const all = $derived(days.map((info) => {
    const blocks = blocksOf(info, today, clock.now).filter((b) => (lessonsOnly ? b.kind === 'lesson' : shows(LAYER[b.kind])));
    // What lasts all day, without what has its place by the clock.
    const whole = lessonsOnly ? null : { ...info, events: info.events.filter((x) => !x.event.start || x.first !== x.last) };
    return { info, blocks: joinWork(blocks, t('calendar.learn')), whole, holds: blocks.length > 0 || (!!whole && whole.tests.length + whole.exams.length + whole.homework.length + whole.events.length > 0) };
  }));
  // Free weekends are left out.
  const shown = $derived(all.filter(({ info, holds }, i) => i < 5 || holds || info.day === picked));
  const bars = $derived(lessonsOnly ? [] : barsIn(shown.map((d) => d.info.day), spansOf(shown.map((d) => d.info))));
  const barred = $derived(new Set(bars.map((b) => b.id)));
  const hours = $derived(hoursAround(all.flatMap((d) => d.blocks)));
  const rows = $derived(Array.from({ length: hours[1] - hours[0] }, (_, i) => hours[0] + i));
  const time = $derived(timeOf(new Date(clock.now)));

  /** The half hour under the pointer. With a finger it is too easy to hit by accident, so there it only picks the day. */
  function tapped(event: MouseEvent, day: string) {
    if ((event.target as HTMLElement).closest('button')) return;
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const half = Math.floor(((event.clientY - box.top) / box.height) * (hours[1] - hours[0]) * 2);
    if (onTime && matchMedia('(pointer: fine)').matches) onTime(day, `${String(hours[0] + Math.floor(half / 2)).padStart(2, '0')}:${half % 2 ? '30' : '00'}`);
    else onDay?.(day);
  }
  const label = (b: Block) => [`${b.start} ${t('timetable.until')} ${b.end}`, b.title, b.state ? t(`times.${b.state}`) : '', b.sub, ...(b.parts ?? []).map((p) => p.title)].filter(Boolean).join(', ');
</script>

{#snippet inside(item: Block)}
  <span class="cf-block-title"><span class="cf-block-long">{item.title.replace(/\//g, '/\u200b')}</span>{#if item.short}<span class="cf-block-short" aria-hidden="true">{item.short}</span>{/if}</span>
  <span class="cf-block-time">{item.start}</span>
  {#if item.state}<span class="cf-block-state">{t(`times.${item.state}`)}</span>{/if}
  {#if item.sub}<span class="cf-block-sub">{item.sub}</span>{/if}
  {#if item.parts}<span class="cf-block-parts">{#each item.parts as p (p.key)}<span class="cf-daychip test" style={p.color}><span class="cf-daychip-short">{p.short}</span></span>{/each}</span>{/if}
{/snippet}

<div class="cf-week" style="--days: {shown.length}; --hours: {hours[1] - hours[0]}" data-testid="week-grid">
  <div class="cf-week-hours" aria-hidden="true">{#each rows as h (h)}<span>{h}</span>{/each}</div>
  {#if bars.length > 0}<div class="cf-week-bars" style="--lanes: {Math.max(...bars.map((b) => b.lane)) + 1}"><Bars {bars} columns={shown.length} /></div>{/if}
  {#each shown as { info, blocks, whole } (info.day)}
    {@const holiday = lessonsOnly || shows('school') ? holidayOn(info.day) : undefined}
    <section class="cf-week-day" class:today={info.day === today} class:picked={info.day === picked} class:past={info.day < today} aria-label={longDay(info.day)}>
      <svelte:element this={onDay ? 'button' : 'div'} class="cf-week-head" type={onDay ? 'button' : undefined} role={onDay ? 'button' : undefined} data-day={info.day} aria-pressed={onDay ? info.day === picked : undefined} aria-label={longDay(info.day)} onclick={() => onDay?.(info.day)}>
        <span class="cf-cal-weekday">{shortWeekday(info.day)}</span><span class="cf-cal-number">{Number(info.day.slice(8))}</span>
      </svelte:element>
      {#if whole}<div class="cf-week-whole"><DayChips info={whole} max={5} filter {barred} /></div>{/if}
      <!-- The same is in reach by keyboard: the day's button and "Add an entry" below. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <ol class="cf-week-lane" class:off={holiday && blocks.every((b) => b.kind !== 'lesson')} onclick={onDay ? (e) => tapped(e, info.day) : undefined}>
        {#if holiday && blocks.every((b) => b.kind !== 'lesson')}<li class="cf-week-holiday"><span class:sr-only={!lessonsOnly}>{holiday.title}</span></li>{/if}
        {#each place(blocks, hours) as { item, from, size, lane, lanes } (item.key)}
          <li class="cf-block is-{item.kind} {item.state ?? ''}" class:joined={item.parts} style="{item.color}; top: {from}%; height: {size}%; left: {(lane / lanes) * 100}%; width: {100 / lanes}%">
            {#if onBlock}<button type="button" class="cf-block-in" aria-label={label(item)} title={item.title} onclick={() => onBlock(item, info)}>{@render inside(item)}</button>
            {:else}<div class="cf-block-in">{@render inside(item)}<span class="sr-only"> {t('timetable.until')} {item.end}</span></div>{/if}
          </li>
        {/each}
        {#if info.day === today && placeIn(time, hours) > 0 && placeIn(time, hours) < 100}<li class="cf-week-now" aria-hidden="true" style:top="{placeIn(time, hours)}%"></li>{/if}
      </ol>
    </section>
  {/each}
</div>
