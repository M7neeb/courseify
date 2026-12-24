<script lang="ts">
  // A sentence without its capital letters: a tap on a word gives it one, another tap takes it away.
  import { capitalize, withoutCapitals } from '../../core/spelling.ts';
  import { t } from '../../i18n/i18n.ts';

  let { text, set, reveal = false, label, onchange }: { text: string; set: number[]; reveal?: boolean; label: string; onchange?: (set: number[]) => void } = $props();
  const sentence = $derived(withoutCapitals(text));
  const shown = $derived(reveal ? sentence.capital : set);
</script>

<div class="cf-commas" role="group" aria-label={label}>
  <p class="cf-commas-line">
    {#each sentence.words as word, i (i)}
      {#if reveal || i === 0}<span class:set={shown.includes(i)}>{shown.includes(i) ? capitalize(word) : word}</span>
      {:else}<button type="button" aria-label={t('german.capital', { word })} aria-pressed={set.includes(i)} onclick={() => onchange?.(set.includes(i) ? set.filter((x) => x !== i) : [...set, i])}>{set.includes(i) ? capitalize(word) : word}</button>{/if}{' '}
    {/each}
  </p>
</div>
