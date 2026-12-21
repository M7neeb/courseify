<script lang="ts">
  // Word pairs ("night : dark = day : ?") and word meanings, in the language the attempt started in.
  import type { BankItem } from '../../../core/iq/types.ts';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const prompt = $derived((item.spec as { prompt: string }).prompt);
  const options = $derived(item.options as string[]);
</script>

<p class="cf-iq-words" lang={item.lang}>{prompt}</p>

<div lang={item.lang}>
  <Options count={options.length} cols={3} narrowCols={1} {picked} {correct} {disabled} {onpick}>
    {#snippet option(i)}<span class="cf-iq-option-text">{options[i]}</span>{/snippet}
  </Options>
</div>
