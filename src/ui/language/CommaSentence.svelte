<script lang="ts">
  // A sentence without its commas: a tap on a word sets one after it, another tap takes it away.
  import { commaMistakes, commaWords } from '../../core/commas.ts';
  import type { Question } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';

  let { question, set, reveal = false, wrong = false, disabled = false, how = true, onchange }: { question: Question; set: number[]; /** Say what to do, where nothing else does. */ how?: boolean; reveal?: boolean; wrong?: boolean; disabled?: boolean; onchange?: (set: number[]) => void } = $props();

  const words = $derived(commaWords(question));
  const mistakes = $derived(commaMistakes(question, set));
  const shown = $derived(reveal ? mistakes.right : set);
  const count = (n: number, one: 'missingOne' | 'extraOne', more: 'missing' | 'extra') => (n === 0 ? '' : n === 1 ? t(`quiz.comma.${one}`) : t(`quiz.comma.${more}`, { n }));
</script>

<div class="cf-commas" role="group" aria-label={question.prompt}>
  {#if how && !reveal}<p class="muted small">{t('quiz.comma.how')}</p>{/if}
  <p class="cf-commas-line">
    {#each words as word, i (i)}
      {#if disabled || reveal}<span class:set={shown.includes(i)}>{word}{#if shown.includes(i)}<b>,</b>{/if}</span>
      {:else}<button type="button" aria-label={t('quiz.comma.word', { word })} aria-pressed={set.includes(i)} onclick={() => onchange?.(set.includes(i) ? set.filter((x) => x !== i) : [...set, i].sort((a, b) => a - b))}>{word}{#if set.includes(i)}<b>,</b>{/if}</button>{/if}{' '}
    {/each}
  </p>
  {#if wrong && !reveal}<p class="cf-commas-count" role="status">{count(mistakes.missing.length, 'missingOne', 'missing')} {count(mistakes.extra.length, 'extraOne', 'extra')}</p>{/if}
</div>
