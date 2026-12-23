<script lang="ts">
  // One block of a page while it is written: it looks as it will be read.
  import { tableRows, type NoteBlock } from '../../core/pages.ts';
  import PhotoStrip from '../../ui/photos/PhotoStrip.svelte';
  import PlainTex from '../../ui/notebook/PlainTex.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { block, number = 0, active, hint = '', onfocus, onkey, onpaste, oninput, onphoto }: {
    block: NoteBlock;
    /** Its place in a numbered list. */
    number?: number;
    active: boolean;
    hint?: string;
    onfocus: () => void;
    onkey: (event: KeyboardEvent, field: 'text' | 'more') => void;
    onpaste: (event: ClipboardEvent) => void;
    oninput: () => void;
    onphoto: () => void;
  } = $props();

  /** As tall as its text; browsers without field-sizing need the height set. */
  function grow(el: HTMLTextAreaElement) {
    if (CSS.supports('field-sizing', 'content')) return;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    el.addEventListener('input', fit);
    let width = 0;
    const watch = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    watch.observe(el);
    return () => {
      el.removeEventListener('input', fit);
      watch.disconnect();
    };
  }
  /** Drawn while nobody writes in it. */
  const drawn = $derived((block.kind === 'formula' || block.kind === 'table') && !active && block.text.trim() !== '');
</script>

<div class="cf-block-row {block.kind}" class:active data-block={block.id} data-testid="block">
  {#if block.kind === 'li'}<span class="cf-block-mark" aria-hidden="true">•</span>{:else if block.kind === 'nr'}<span class="cf-block-mark" aria-hidden="true">{number}.</span>{/if}
  {#if block.kind === 'photo'}
    <div class="cf-block-photo">
      <PhotoStrip ids={[block.photo!]} onremove={onphoto} />
      <textarea rows="1" maxlength="300" data-field="text" aria-label={t('pages.caption')} placeholder={t('pages.caption')} bind:value={block.text} {onfocus} {oninput} onkeydown={(e) => onkey(e, 'text')} {@attach grow}></textarea>
    </div>
  {:else if drawn}
    <button type="button" class="cf-block-drawn" aria-label={t(block.kind === 'table' ? 'pages.editTable' : 'pages.editFormula', { text: block.text })} onclick={onfocus}>
      {#if block.kind === 'formula'}<PlainTex text={block.text} />
      {:else}{@const rows = tableRows(block.text)}<span class="cf-read-table"><table><tbody>{#each rows as r, i (i)}<tr>{#each r as c, j (j)}{#if i === 0}<th>{c}</th>{:else}<td>{c}</td>{/if}{/each}</tr>{/each}</tbody></table></span>{/if}
    </button>
  {:else}
    <textarea rows="1" maxlength="6000" data-field="text" aria-label={t(`pages.kind.${block.kind}`)} placeholder={hint || (block.kind === 'p' ? '' : t(`pages.hint.${block.kind}`))} spellcheck={block.kind !== 'formula'} autocapitalize={block.kind === 'formula' ? 'off' : 'sentences'} bind:value={block.text} {onfocus} {onpaste} {oninput} onkeydown={(e) => onkey(e, 'text')} {@attach grow}></textarea>
    {#if block.kind === 'term'}<textarea rows="1" maxlength="6000" data-field="more" aria-label={t('pages.meaning')} placeholder={t('pages.meaning')} bind:value={() => block.more ?? '', (v) => (block.more = v)} {onfocus} {oninput} onkeydown={(e) => onkey(e, 'more')} {@attach grow}></textarea>{/if}
    {#if block.kind === 'formula' && block.text.trim()}<div class="cf-block-preview" aria-hidden="true"><PlainTex text={block.text} /></div>{/if}
    {#if block.kind === 'table' && active}<p class="cf-block-help">{t('pages.tableHelp')}</p>{/if}
  {/if}
</div>
