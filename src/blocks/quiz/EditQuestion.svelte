<script lang="ts">
  // "Edit question" under a question: fix a typo, a wrong answer key or the explanation right here,
  // in the language being shown. The course itself is changed, so the fix stays.
  import type { BlockContext, QuestionKind } from '../../core/types.ts';
  import type { QuestionEdit } from '../../core/editQuestion.ts';
  import { t } from '../../i18n/i18n.ts';

  let { ctx, questionId, kind }: { ctx: BlockContext; questionId: string; kind: QuestionKind } = $props();

  let draft = $state<QuestionEdit | null>(null);
  let accepted = $state('');
  let error = $state('');
  let saved = $state(false);
  let busy = false;

  const canEdit = $derived(ctx.editableQuestion?.(questionId) != null);

  function open() {
    const values = ctx.editableQuestion?.(questionId);
    if (!values) return;
    draft = values;
    accepted = Array.isArray(values.answer) ? values.answer.join('\n') : String(values.answer);
    error = '';
    saved = false;
  }

  function toggle(i: number) {
    if (!draft) return;
    const list = Array.isArray(draft.answer) ? (draft.answer as number[]) : [];
    draft.answer = list.includes(i) ? list.filter((x) => x !== i) : [...list, i].sort((a, b) => a - b);
  }

  async function save() {
    if (!draft || !ctx.editQuestion || busy) return;
    const edit: QuestionEdit = { ...$state.snapshot(draft) };
    if (kind === 'short-answer' || kind === 'fill-blank') {
      const list = accepted.split('\n').map((s) => s.trim()).filter(Boolean);
      if (list.length === 0) {
        error = t('editq.error.answer');
        return;
      }
      edit.answer = list.length === 1 ? list[0] : list;
    } else if (kind === 'numeric') {
      const n = Number(accepted.replace(',', '.'));
      if (accepted.trim() === '' || !Number.isFinite(n)) {
        error = t('editq.error.number');
        return;
      }
      edit.answer = n;
    } else if (kind === 'multi-select' && (edit.answer as number[]).length === 0) {
      error = t('editq.error.answer');
      return;
    }
    busy = true;
    const why = await ctx.editQuestion(questionId, edit);
    busy = false;
    if (why) {
      error = why === 'prompt' ? t('editq.error.prompt') : why === 'options' ? t('editq.error.options') : why === 'storage' ? t('editq.error.storage') : t('editq.error.other');
      return;
    }
    draft = null;
    saved = true;
  }
</script>

{#if canEdit && ctx.editQuestion}
  {#if draft}
    <fieldset class="report-form edit-q" data-testid="edit-question">
      <legend>{t('editq.title')}</legend>
      <label for={'edit-prompt-' + questionId} class="small">{t('editq.prompt')}</label>
      <textarea id={'edit-prompt-' + questionId} rows="3" bind:value={draft.prompt}></textarea>

      {#if draft.options && (kind === 'multiple-choice' || kind === 'multi-select')}
        <p class="small edit-q-label">{kind === 'multi-select' ? t('editq.optionsMany') : t('editq.optionsOne')}</p>
        {#each draft.options as _, i (i)}
          <div class="edit-q-option">
            {#if kind === 'multi-select'}
              <input type="checkbox" aria-label={t('editq.right', { n: i + 1 })} checked={Array.isArray(draft.answer) && (draft.answer as number[]).includes(i)} onchange={() => toggle(i)} />
            {:else}
              <input type="radio" name={'edit-right-' + questionId} aria-label={t('editq.right', { n: i + 1 })} checked={draft.answer === i} onchange={() => draft && (draft.answer = i)} />
            {/if}
            <input type="text" aria-label={t('editq.option', { n: i + 1 })} bind:value={draft.options[i]} />
          </div>
        {/each}
      {:else if kind === 'true-false'}
        <p class="small edit-q-label">{t('editq.optionsOne')}</p>
        <label class="cf-choice"><input type="radio" name={'edit-tf-' + questionId} checked={draft.answer === true} onchange={() => draft && (draft.answer = true)} />{t('editq.true')}</label>
        <label class="cf-choice"><input type="radio" name={'edit-tf-' + questionId} checked={draft.answer === false} onchange={() => draft && (draft.answer = false)} />{t('editq.false')}</label>
      {:else if kind === 'numeric'}
        <label for={'edit-answer-' + questionId} class="small">{t('editq.number')}</label>
        <input id={'edit-answer-' + questionId} type="text" inputmode="decimal" bind:value={accepted} />
      {:else}
        <label for={'edit-answer-' + questionId} class="small">{t('editq.accepted')}</label>
        <textarea id={'edit-answer-' + questionId} rows="3" bind:value={accepted}></textarea>
      {/if}

      <label for={'edit-expl-' + questionId} class="small">{t('editq.explanation')}</label>
      <textarea id={'edit-expl-' + questionId} rows="3" bind:value={draft.explanation}></textarea>
      {#if error}<p class="small edit-q-error" role="alert">{error}</p>{/if}
      <div class="row">
        <button type="button" class="btn" onclick={save}>{t('editq.save')}</button>
        <button type="button" class="link small" onclick={() => (draft = null)}>{t('common.cancel')}</button>
      </div>
    </fieldset>
  {:else}
    <p class="small edit-q-line">
      <button type="button" class="link small report-link" onclick={open}>{t('editq.open')}</button>
      {#if saved}<span class="muted" role="status">{t('editq.saved')}</span>{/if}
    </p>
  {/if}
{/if}
