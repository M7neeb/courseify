<script lang="ts">
  // The documents an exam task refers to (Anlagen). On a wide screen they sit next to the
  // questions, one tab per document; on a phone each one opens full screen and closes back to the
  // question, so nothing has to be scrolled past.
  import { renderMarkdown } from '../../core/markdown.ts';
  import type { Attachment } from '../../core/localize.ts';
  import { t } from '../../i18n/i18n.ts';

  let { items }: { items: Attachment[] } = $props();
  let current = $state(0);
  let dialog: HTMLDialogElement | undefined = $state();
  const shown = $derived(items[Math.min(current, items.length - 1)]);

  function choose(i: number) {
    current = i;
    if (window.matchMedia('(max-width: 699px)').matches) dialog?.showModal();
  }
</script>

<aside class="quiz-attachments" aria-label={t('quiz.attachments')} data-testid="quiz-attachments">
  <p class="quiz-attachments-label">{t('quiz.attachments')}</p>
  <div class="quiz-attachments-tabs" role="tablist">
    {#each items as item, i (i)}
      <button type="button" role="tab" aria-selected={i === current} class:active={i === current} onclick={() => choose(i)} data-testid="attachment-tab">
        <span class="quiz-attachments-num">{t('quiz.attachmentNo', { n: i + 1 })}</span>
        {item.title}
      </button>
    {/each}
  </div>
  {#if shown}
    <div class="quiz-attachments-body prose" role="tabpanel" data-testid="attachment-body">{@html renderMarkdown(shown.body)}</div>
  {/if}
</aside>

<dialog bind:this={dialog} class="quiz-attachment-sheet" aria-labelledby="attachment-sheet-title" data-testid="attachment-sheet">
  {#if shown}
    <div class="quiz-attachment-sheet-head">
      <h2 id="attachment-sheet-title"><span class="quiz-attachments-num">{t('quiz.attachmentNo', { n: current + 1 })}</span> {shown.title}</h2>
      <button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={() => dialog?.close()}>{t('quiz.backToTask')}</button>
    </div>
    <div class="prose">{@html renderMarkdown(shown.body)}</div>
  {/if}
</dialog>

<style>
  .quiz-attachments {
    margin: 0 0 16px;
    border: 1px solid var(--line);
    border-radius: var(--radius-ctl);
    background: var(--surface);
  }
  .quiz-attachments-label {
    margin: 0;
    padding: 10px 14px 0;
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .quiz-attachments-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0 6px;
    padding: 8px 14px 0;
    border-bottom: 1px solid var(--line);
  }
  .quiz-attachments-tabs button {
    flex: none;
    padding: 8px 10px;
    border: 0;
    border-bottom: 3px solid transparent;
    background: none;
    color: var(--muted);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .quiz-attachments-tabs button.active {
    color: var(--ink);
    border-bottom-color: var(--accent);
  }
  .quiz-attachments-num {
    font-variant-numeric: tabular-nums;
    color: var(--muted);
    font-weight: 700;
    margin-right: 4px;
  }
  .quiz-attachments-body {
    padding: 12px 14px;
    max-height: 45vh;
    overflow: auto;
  }
  .quiz-attachment-sheet {
    width: 100vw;
    max-width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    margin: 0;
    padding: 16px 16px calc(16px + env(safe-area-inset-bottom));
    border: 0;
    background: var(--bg);
    color: var(--ink);
  }
  .quiz-attachment-sheet-head {
    position: sticky;
    top: -16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin: -16px -16px 12px;
    padding: calc(12px + env(safe-area-inset-top)) 16px 12px;
    background: var(--bg);
    border-bottom: 1px solid var(--line);
  }
  .quiz-attachment-sheet-head h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  .quiz-attachments :global(table),
  .quiz-attachment-sheet :global(table) {
    display: block;
    overflow-x: auto;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  .quiz-attachments :global(th),
  .quiz-attachments :global(td),
  .quiz-attachment-sheet :global(th),
  .quiz-attachment-sheet :global(td) {
    padding: 4px 10px;
    border: 1px solid var(--line);
    text-align: left;
  }
  /* On a phone the tabs are the way in; the document opens full screen. */
  @media (max-width: 699px) {
    .quiz-attachments-tabs {
      flex-direction: column;
      border-bottom: 0;
      padding-bottom: 10px;
    }
    .quiz-attachments-tabs button {
      text-align: left;
      border: 1px solid var(--line);
      border-radius: var(--radius-ctl);
      min-height: 44px;
    }
    .quiz-attachments-tabs button.active {
      border-color: var(--line);
      color: var(--muted);
    }
    .quiz-attachments-body {
      display: none;
    }
  }
  /* Wide screens: the documents stay beside the questions while you work. */
  @media (min-width: 1200px) {
    .quiz-attachments {
      position: sticky;
      top: calc(var(--cf-header-h) + 12px);
      margin: 0;
    }
    .quiz-attachments-body {
      max-height: calc(100vh - var(--cf-header-h) - 140px);
    }
  }
</style>
