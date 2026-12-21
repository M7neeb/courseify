<script lang="ts">
  // The answer choices of a puzzle, lettered like an exam paper. In practice, after the pick, the
  // right one is marked; real puzzles never mark anything.
  import type { Snippet } from 'svelte';
  import { t } from '../../../i18n/i18n.ts';

  let {
    count,
    cols,
    narrowCols = cols,
    picked = null,
    correct = null,
    disabled = false,
    figure = false,
    onpick,
    option
  }: {
    count: number;
    cols: number;
    narrowCols?: number;
    picked?: number | null;
    correct?: number | null;
    disabled?: boolean;
    /** Options that are pictures get a spoken name; text options read their own text. */
    figure?: boolean;
    onpick: (i: number) => void;
    option: Snippet<[number]>;
  } = $props();

  const LETTERS = 'ABCDEFGH';
</script>

<div class="cf-iq-options" class:figure style:--cols={cols} style:--narrow-cols={narrowCols}>
  {#each Array.from({ length: count }, (_, i) => i) as i (i)}
    <button
      type="button"
      class="cf-iq-option"
      class:picked={picked === i}
      class:right={correct === i}
      data-testid="iq-option"
      {disabled}
      aria-label={figure ? t('tests.run.option', { n: LETTERS[i] }) : undefined}
      aria-pressed={picked === i}
      onclick={() => onpick(i)}
    >
      <span class="cf-iq-letter" aria-hidden="true">{LETTERS[i]}</span>
      {@render option(i)}
    </button>
  {/each}
</div>
