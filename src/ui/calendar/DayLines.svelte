<script lang="ts">
  // A day in a few lines, on Home and in the week view.
  import { isHoliday } from '../../core/schoolStore.svelte.ts';
  import { lines, type DayInfo } from './day.ts';

  /** `untimed`: only what the timed plan next to it leaves out. */
  let { info, untimed = false }: { info: DayInfo; untimed?: boolean } = $props();
  const shown = $derived(lines(info).filter((l) => !untimed || !(l.time && !l.open) && l.kind !== 'study' && !info.toDo.includes(l.key) && !isHoliday({ id: l.key })));
</script>

{#if shown.length > 0}<ul class="cf-cal-lines">
  {#each shown as line (line.kind + line.key)}
    <li class={line.kind} class:done={line.done}>
      <span class="cf-cal-when">{#if line.time}{line.time}{:else}<span class="cf-cal-mark {line.kind}" aria-hidden="true"></span>{/if}</span>
      <span>{line.text}</span>
    </li>
  {/each}
</ul>{/if}
