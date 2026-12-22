<script lang="ts">
  // The small signs under a date: a square for a test, a dot for an entry, a ring for homework,
  // and a bar as long as the study time.
  import { isHoliday } from '../../core/schoolStore.svelte.ts';
  import type { DayInfo } from './day.ts';

  let { info }: { info: DayInfo } = $props();
  const open = $derived(info.homework.some((x) => !x.done));
  // An hour fills the bar.
  const share = $derived(Math.min(100, Math.max(20, (info.minutes / 60) * 100)));
</script>

<span class="cf-cal-marks" aria-hidden="true">
  {#if info.tests.length + info.exams.length > 0}<span class="cf-cal-mark test"></span>{/if}
  {#if info.events.some((x) => !isHoliday(x.event))}<span class="cf-cal-mark event"></span>{/if}
  {#if open}<span class="cf-cal-mark homework"></span>{/if}
</span>
<span class="cf-cal-load" aria-hidden="true">{#if info.minutes > 0}<span style:width={share + '%'}></span>{/if}</span>
