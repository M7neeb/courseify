<script lang="ts">
  // Odd one out: five figures, the options are the figures themselves.
  import type { BankItem } from '../../../core/iq/types.ts';
  import type { Cell } from '../../../core/iq/gen/matrix.ts';
  import CellFigure from './CellFigure.svelte';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const figures = $derived((item.spec as { figures: Cell[] }).figures);
</script>

<Options count={figures.length} cols={5} narrowCols={3} figure {picked} {correct} {disabled} {onpick}>
  {#snippet option(i)}<CellFigure cell={figures[i]} />{/snippet}
</Options>
