<script lang="ts">
  import type { Block, BlockContext } from '../../core/types.ts';
  import { renderMarkdown } from '../../core/markdown.ts';
  import { resolveFlashcards } from '../../core/localize.ts';
  import SayButton from '../../ui/SayButton.svelte';
  import { sayAll } from '../../core/say.ts';
  import { inlineVoice, voiceLang } from '../../ui/voice.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { block, ctx }: { block: Block; ctx?: BlockContext } = $props();
  const cards = $derived(resolveFlashcards(block, ctx?.explanationLanguage ?? 'en'));
  const lang = $derived(ctx ? voiceLang(ctx.courseId) : undefined);
  // In a language course the harder and more useful way round: see the meaning, say the foreign word.
  let swapped = $state(false);
  let index = $state(0);
  let revealed = $state(false);
  let known = $state(0);
  let finished = $state(false);

  function next(remembered: boolean) {
    if (remembered) known += 1;
    if (index + 1 >= cards.length) finished = true;
    else index += 1;
    revealed = false;
  }

  function restart() {
    index = 0;
    known = 0;
    finished = false;
    revealed = false;
  }
</script>

{#if cards.length > 0}
  <section class="block flashcard-deck" data-voice={ctx ? inlineVoice(ctx.courseId) : undefined} aria-label={t('flashcards.title')}>
    {#if finished}
      <div class="flashcard-finish" role="status">
        <p class="flashcard-count">{t('flashcards.sessionComplete')}</p>
        <h2>{t('flashcards.remembered', { known, total: cards.length })}</h2>
        <button type="button" class="btn" onclick={restart}>{t('flashcards.again')}</button>
      </div>
    {:else}
      {@const card = cards[index]}
      {@const atFront = revealed === swapped}
      <div class="flashcard-topline">
        <span>{t('flashcards.title')}</span>
        <span class="muted">{t('flashcards.cardOf', { current: index + 1, total: cards.length })}</span>
      </div>
      <div class="flashcard" class:revealed aria-live="polite">
        <p class="flashcard-face-label">{atFront ? t('flashcards.front') : t('flashcards.back')}</p>
        <div class="prose flashcard-copy">{@html renderMarkdown(atFront ? card.front : card.back)}</div>
        {#if lang && atFront}{#key index}<SayButton text={sayAll(card.front)} {lang} big />{/key}{/if}
      </div>
      {#if !revealed}
        <button type="button" class="btn" onclick={() => (revealed = true)}>{t('flashcards.reveal')}</button>
      {:else}
        <div class="row flashcard-actions">
          <button type="button" class="btn" onclick={() => next(false)}>{t('flashcards.practiceAgain')}</button>
          <button type="button" class="btn primary" onclick={() => next(true)}>{t('flashcards.knowIt')}</button>
        </div>
      {/if}
      {#if lang}<label class="check flashcard-swap"><input type="checkbox" bind:checked={swapped} onchange={() => (revealed = false)} />{t('mycards.swap')}</label>{/if}
    {/if}
  </section>
{/if}
