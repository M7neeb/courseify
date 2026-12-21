<script lang="ts">
  // Pattern grid: three rows of three, the last cell missing; eight pieces to choose from.
  import type { BankItem } from '../../../core/iq/types.ts';
  import type { Cell, GridSpec } from '../../../core/iq/gen/matrix.ts';
  import CellFigure from './CellFigure.svelte';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const spec = $derived(item.spec as GridSpec);
  const options = $derived(item.options as Cell[]);
</script>

<div class="cf-iq-grid">
  {#each spec.cells as cell, i (i)}
    <div class="cf-iq-grid-cell">
      {#if cell}<CellFigure {cell} />{:else}<span class="cf-iq-missing" aria-hidden="true">?</span>{/if}
    </div>
  {/each}
</div>

<Options count={options.length} cols={4} figure {picked} {correct} {disabled} {onpick}>
  {#snippet option(i)}<CellFigure cell={options[i]} />{/snippet}
</Options>
