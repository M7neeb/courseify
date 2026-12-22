<script lang="ts">
  // What comes next: five frames in which figures walk along the edge and an arrow turns.
  import type { BankItem } from '../../../core/iq/types.ts';
  import type { Frame, StepsSpec } from '../../../core/iq/gen/steps.ts';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const spec = $derived(item.spec as StepsSpec);
  const options = $derived(item.options as Frame[]);

  // Places 0 to 7, clockwise from the top left corner.
  const AT = [[20, 20], [50, 20], [80, 20], [80, 50], [80, 80], [50, 80], [20, 80], [20, 50]];
</script>

{#snippet frame(places: Frame)}
  <svg class="cf-iq-frame" viewBox="0 0 100 100" aria-hidden="true">
    <rect class="edge" x="4" y="4" width="92" height="92" />
    {#each spec.walkers as walker, w (walker)}
      {@const [x, y] = AT[places[w]]}
      {#if walker === 'disc'}
        <circle class="dark" cx={x} cy={y} r="10" />
      {:else if walker === 'square'}
        <rect class="light" x={x - 9} y={y - 9} width="18" height="18" />
      {:else if walker === 'triangle'}
        <polygon class="grey" points="{x},{y - 11} {x + 11},{y + 9} {x - 11},{y + 9}" />
      {:else}
        <!-- Drawn pointing up, which is place 1. -->
        <path class="arrow" d="M50 64V37M42 46l8-10 8 10" transform="rotate({(places[w] - 1) * 45} 50 50)" />
      {/if}
    {/each}
  </svg>
{/snippet}

<ol class="cf-iq-frames">
  {#each spec.frames as f, i (i)}<li>{@render frame(f)}</li>{/each}
  <li class="next"><span class="cf-iq-missing" aria-hidden="true">?</span></li>
</ol>

<Options count={options.length} cols={4} figure {picked} {correct} {disabled} {onpick}>
  {#snippet option(i)}{@render frame(options[i])}{/snippet}
</Options>
