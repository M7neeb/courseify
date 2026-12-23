<script lang="ts">
  // A month, week by week. Each day says what is on it; what lasts longer runs through as a bar.
  import { barsIn } from '../../core/calendarGrid.ts';
  import { holidayOn } from '../../core/schoolStore.svelte.ts';
  import Bars from '../../ui/calendar/Bars.svelte';
  import { dayLabel, duration, monthName, shortWeekday, type DayInfo } from '../../ui/calendar/day.ts';
  import DayChips from '../../ui/calendar/DayChips.svelte';
  import { shows, spansOf } from '../../ui/calendar/layers.ts';
  import SchoolStrip from '../../ui/calendar/SchoolStrip.svelte';

  let { days, month, today, picked, tabDay, onDay, onkeydown }: { days: DayInfo[]; month: string; today: string; picked: string; tabDay: string; onDay: (day: string) => void; onkeydown: (event: KeyboardEvent) => void } = $props();

  const weeks = $derived(Array.from({ length: days.length / 7 }, (_, w) => {
    const row = days.slice(w * 7, w * 7 + 7);
    const bars = barsIn(row.map((d) => d.day), spansOf(row), 2);
    return { row, bars, barred: new Set(bars.map((b) => b.id)), lanes: bars.reduce((n, b) => Math.max(n, b.lane + 1), 0) };
  }));
</script>

<div class="cf-cal-head" aria-hidden="true">{#each days.slice(0, 7) as d (d.day)}<span>{shortWeekday(d.day)}</span>{/each}</div>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="cf-cal-grid" {onkeydown} role="group" aria-label={monthName(`${month}-15`)}>
  {#each weeks as { row, bars, barred, lanes } (row[0]!.day)}
    <div class="cf-cal-line" style="--lanes: {lanes}">
      {#each row as d (d.day)}
        <button
          type="button"
          data-day={d.day}
          class:outside={!d.day.startsWith(month)}
          class:past={d.day < today}
          class:today={d.day === today}
          class:test={d.tests.length + d.exams.length > 0}
          class:free={d.free}
          class:holiday={shows('school') && !!holidayOn(d.day)}
          aria-pressed={d.day === picked}
          aria-current={d.day === today ? 'date' : undefined}
          aria-label={dayLabel(d, today)}
          tabindex={d.day === tabDay ? 0 : -1}
          onclick={() => onDay(d.day)}
        >
          <span class="cf-cal-top"><span class="cf-cal-number">{Number(d.day.slice(8))}</span>{#if d.minutes > 0 && shows('study')}<span class="cf-cal-minutes">{duration(d.minutes)}</span>{/if}</span>
          <DayChips info={d} filter {barred} />
          {#if d.school.length > 0 && shows('school')}<SchoolStrip lessons={d.school} />{/if}
        </button>
      {/each}
      <Bars {bars} columns={7} />
    </div>
  {/each}
</div>
