<script lang="ts">
  // The right answer with what was missing or wrong in it marked.
  import { letters } from '../../core/deckLearn.ts';

  let { given, wanted }: { given: string; wanted: string } = $props();
  const parts = $derived(given.trim() ? letters(given, wanted) : [{ text: wanted, ok: true }]);
</script>

<span class="cf-letters" dir="auto">{#each parts as p, i (i)}{#if p.ok}{p.text}{:else}<mark>{p.text}</mark>{/if}{/each}</span>
