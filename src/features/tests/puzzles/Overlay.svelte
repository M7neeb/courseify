<script lang="ts">
  // Line overlays: a 3x3 grid of line figures where the first two cells of a row make the third.
  import type { BankItem } from '../../../core/iq/types.ts';
  import type { OverlaySpec, Strokes } from '../../../core/iq/gen/overlay.ts';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const spec = $derived(item.spec as OverlaySpec);
  const options = $derived(item.options as Strokes[]);

  // Bit k of a cell draws line k: four sides, two diagonals, the middle lines.
  const LINES = [[16, 16, 84, 16], [84, 16, 84, 84], [84, 84, 16, 84], [16, 84, 16, 16], [16, 16, 84, 84], [84, 16, 16, 84], [50, 16, 50, 84], [16, 50, 84, 50]];
</script>

{#snippet figure(cell: Strokes)}
  <svg class="cf-iq-lines" viewBox="0 0 100 100" aria-hidden="true">
    {#each LINES as [x1, y1, x2, y2], k (k)}
      {#if cell & (1 << k)}<line {x1} {y1} {x2} {y2} />{/if}
    {/each}
  </svg>
{/snippet}

<div class="cf-iq-grid">
  {#each spec.cells as cell, i (i)}
    <div class="cf-iq-grid-cell">
      {#if cell !== null}{@render figure(cell)}{:else}<span class="cf-iq-missing" aria-hidden="true">?</span>{/if}
    </div>
  {/each}
</div>

<Options count={options.length} cols={4} figure {picked} {correct} {disabled} {onpick}>
  {#snippet option(i)}{@render figure(options[i])}{/snippet}
</Options>
