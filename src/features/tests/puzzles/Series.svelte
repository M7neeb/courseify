<script lang="ts">
  // Number or letter series: six terms, then the one to find.
  import type { BankItem } from '../../../core/iq/types.ts';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const terms = $derived((item.spec as { terms: (number | string)[] }).terms);
  const options = $derived(item.options as (number | string)[]);
</script>

<ol class="cf-iq-series">
  {#each terms as term, i (i)}<li>{term}</li>{/each}
  <li class="cf-iq-missing">?</li>
</ol>

<Options count={options.length} cols={5} {picked} {correct} {disabled} {onpick}>
  {#snippet option(i)}<span class="cf-iq-option-text">{options[i]}</span>{/snippet}
</Options>
