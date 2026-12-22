<script lang="ts">
  // A day in a few lines, on Home and in the week view.
  import { lines, type DayInfo } from './day.ts';

  let { info }: { info: DayInfo } = $props();
</script>

<ul class="cf-cal-lines">
  {#each lines(info) as line (line.kind + line.key)}
    <li class={line.kind} class:done={line.done}>
      <span class="cf-cal-when">{#if line.time}{line.time}{:else}<span class="cf-cal-mark {line.kind}" aria-hidden="true"></span>{/if}</span>
      <span>{line.text}</span>
    </li>
  {/each}
</ul>
