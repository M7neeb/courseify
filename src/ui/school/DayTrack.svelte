<script lang="ts">
  // The day as one line from morning to evening: lessons, learning, dates, and where it stands now.
  import { hoursAround, place, placeIn } from '../../core/schoolNow.ts';
  import type { DayInfo } from '../calendar/day.ts';
  import { blocksOf } from './blocks.ts';
  import { timeOf } from '../../core/school/text.ts';
  import { today as clock } from '../../core/today.svelte.ts';

  let { info, today }: { info: DayInfo; today: string } = $props();
  const blocks = $derived(blocksOf(info, today, clock.now));
  const hours = $derived(hoursAround(blocks, [8, 18]));
  const placed = $derived(place(blocks, hours));
  const time = $derived(info.day === today ? timeOf(new Date(clock.now)) : '');
  const marks = $derived(Array.from({ length: Math.floor((hours[1] - hours[0]) / 2) + 1 }, (_, i) => hours[0] + i * 2));
</script>

<div class="cf-track" aria-hidden="true">
  <div class="cf-track-line">
    {#each placed as { item, from, size, lane, lanes } (item.key)}
      <span class="cf-block is-{item.kind} {item.state ?? ''}" style="{item.color}; left: {from}%; width: {size}%; top: {(lane / lanes) * 100}%; height: {100 / lanes}%">{#if size > 5}<span>{item.short}</span>{/if}</span>
    {/each}
    {#if time && placeIn(time, hours) > 0 && placeIn(time, hours) < 100}<span class="cf-track-now" style:left="{placeIn(time, hours)}%"></span>{/if}
  </div>
  <div class="cf-track-hours">{#each marks as h (h)}<span style:left="{((h - hours[0]) / (hours[1] - hours[0])) * 100}%">{h}</span>{/each}</div>
</div>
