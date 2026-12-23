<script lang="ts">
  // Holidays, trips and other long dates as bars through a row of days.
  import type { Bar } from '../../core/calendarGrid.ts';
  import { isHoliday } from '../../core/schoolStore.svelte.ts';

  let { bars, columns }: { bars: readonly Bar[]; columns: number } = $props();
</script>

{#each bars as b (b.id + b.first)}
  <span class="cf-bar" class:holiday={isHoliday(b)} class:before={b.before} class:after={b.after} style="left: {(b.from / columns) * 100}%; width: {(b.size / columns) * 100}%; --lane: {b.lane}" aria-hidden="true"><span>{b.title}</span></span>
{/each}
