<script lang="ts">
  // Number grid: in each row the first two numbers make the third.
  import type { BankItem } from '../../../core/iq/types.ts';
  import type { NumberGridSpec } from '../../../core/iq/gen/numberGrid.ts';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const rows = $derived((item.spec as NumberGridSpec).rows);
  const options = $derived(item.options as number[]);
</script>

<table class="cf-iq-numbers">
  <tbody>
    {#each rows as row, r (r)}
      <tr>{#each row as v, c (c)}<td class:cf-iq-missing={v === null}>{v ?? '?'}</td>{/each}</tr>
    {/each}
  </tbody>
</table>

<Options count={options.length} cols={5} {picked} {correct} {disabled} {onpick}>
  {#snippet option(i)}<span class="cf-iq-option-text">{options[i]}</span>{/snippet}
</Options>
