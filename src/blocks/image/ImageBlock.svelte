<script lang="ts">
  // A picture in a lesson. Course files only suggest what to show ("searchTerm"), because a writer
  // cannot know a real picture address. The learner picks a free picture from Wikimedia Commons
  // (searched only when asked), or pastes any link. A picture that does not load, or cannot load
  // offline, gives way to its description and the ways to find another, never to a broken icon.
  import type { Block, BlockContext } from '../../core/types.ts';
  import { imageSearchUrl } from '../../core/image-search.ts';
  import { resolveImageAlt, resolveImageCaption } from '../../core/localize.ts';
  import { searchCommons, type CommonsPicture } from '../../core/commons.ts';
  import { t } from '../../i18n/i18n.ts';

  let { block, ctx }: { block: Block; ctx: BlockContext } = $props();

  // A link the learner chose always wins over whatever the course file contains.
  const url = $derived(ctx.getImageOverride(block.id) ?? (typeof block.url === 'string' && block.url.trim() !== '' ? block.url : undefined));
  const credit = $derived(ctx.getImageOverride(block.id) ? ctx.getImageCredit(block.id) : undefined);
  const searchTerm = $derived(typeof block.searchTerm === 'string' ? block.searchTerm.trim() : '');
  const caption = $derived(resolveImageCaption(block, ctx.explanationLanguage));
  // Never a picture without words: the caption or the search words stand in for a missing description.
  const alt = $derived(resolveImageAlt(block, ctx.explanationLanguage).trim() || caption.trim() || searchTerm);

  let loaded = $state(false);
  let failed = $state(false);
  let changing = $state(false);
  let draft = $state('');
  let error = $state('');

  type Pick = { state: 'idle' } | { state: 'loading' } | { state: 'done'; pictures: CommonsPicture[] } | { state: 'failed'; offline: boolean };
  let pick = $state<Pick>({ state: 'idle' });

  // A new picture starts loading afresh.
  $effect(() => {
    void url;
    loaded = false;
    failed = false;
  });

  async function findPictures() {
    if (!searchTerm) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      pick = { state: 'failed', offline: true };
      return;
    }
    pick = { state: 'loading' };
    try {
      pick = { state: 'done', pictures: await searchCommons(searchTerm) };
    } catch {
      pick = { state: 'failed', offline: typeof navigator !== 'undefined' && navigator.onLine === false };
    }
  }

  function choose(picture: CommonsPicture) {
    ctx.setImageOverride(block.id, picture.url, picture.credit);
    pick = { state: 'idle' };
    changing = false;
  }

  function save() {
    const value = draft.trim();
    if (!/^https?:\/\//i.test(value)) {
      error = t('image.invalid');
      return;
    }
    ctx.setImageOverride(block.id, value);
    draft = '';
    error = '';
    changing = false;
  }

  const offlineNow = () => typeof navigator !== 'undefined' && navigator.onLine === false;
</script>

<section class="block image cf-image">
  {#if url && !failed}
    <figure class="image-figure">
      <div class="cf-image-frame" class:loading={!loaded}>
        <img src={url} {alt} loading="lazy" decoding="async" referrerpolicy="no-referrer" onload={() => (loaded = true)} onerror={() => (failed = true)} />
      </div>
      {#if caption}<figcaption>{caption}</figcaption>{/if}
      {#if credit}
        <p class="cf-image-credit">
          {t('image.creditBy', { author: credit.author || t('image.creditUnknown') })},
          {#if credit.licenceUrl}<a href={credit.licenceUrl} target="_blank" rel="noopener noreferrer">{credit.licence}</a>{:else}{credit.licence}{/if},
          <a href={credit.source} target="_blank" rel="noopener noreferrer">{t('image.creditSource')}</a>
        </p>
      {/if}
    </figure>
    <p class="image-links">
      <button type="button" class="link" onclick={() => (changing = !changing)} aria-expanded={changing}>{t('image.change')}</button>
    </p>
  {:else}
    <div class="cf-media-fallback cf-image-placeholder">
      {#if url && failed}
        <p class="cf-media-fallback-title">{offlineNow() ? t('image.offline') : t('image.broken')}</p>
      {:else}
        <p class="cf-media-fallback-title">{t('image.suggested')}</p>
      {/if}
      {#if alt}<p>{alt}</p>{/if}
      {#if searchTerm}
        <div class="row">
          <button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={findPictures} disabled={pick.state === 'loading'}>{t('image.find')}</button>
          <a class="cf-btn cf-btn-ghost cf-btn-small" href={imageSearchUrl(searchTerm)} target="_blank" rel="noopener noreferrer">{t('image.search')}</a>
        </div>
      {/if}
    </div>
  {/if}

  {#if changing && url && !failed && searchTerm && pick.state === 'idle'}
    <p><button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={findPictures}>{t('image.find')}</button></p>
  {/if}

  {#if pick.state !== 'idle'}
    <div class="cf-image-picker" aria-live="polite">
      {#if pick.state === 'loading'}
        <p class="cf-muted" role="status">{t('image.finding')}</p>
      {:else if pick.state === 'failed'}
        <p class="cf-field-issue" role="alert">{pick.offline ? t('image.findOffline') : t('image.findFailed')}</p>
        <button type="button" class="link" onclick={findPictures}>{t('image.tryAgain')}</button>
      {:else if pick.pictures.length === 0}
        <p class="cf-muted" role="status">{t('image.noneFound')}</p>
      {:else}
        <p class="cf-small cf-muted">{t('image.pickHint')}</p>
        <ul class="cf-image-choices">
          {#each pick.pictures as picture (picture.url)}
            <li>
              <button type="button" class="cf-image-choice" onclick={() => choose(picture)} aria-label={t('image.useThis', { title: picture.title })}>
                <img src={picture.thumb} alt="" loading="lazy" referrerpolicy="no-referrer" onerror={(e) => ((e.currentTarget as HTMLImageElement).closest('li')!.hidden = true)} />
                <span class="cf-image-choice-title">{picture.title}</span>
                <span class="cf-image-choice-licence">{picture.credit.licence}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      <button type="button" class="link small" onclick={() => (pick = { state: 'idle' })}>{t('image.closePicker')}</button>
    </div>
  {/if}

  {#if !url || changing || failed}
    <details class="image-paste" open={!searchTerm}>
      <summary>{t('image.paste')}</summary>
      <div class="row">
        <label class="sr-only" for={'img-' + block.id}>{t('image.paste')}</label>
        <input id={'img-' + block.id} type="url" bind:value={draft} placeholder="https://…/diagram.png" aria-invalid={error ? 'true' : undefined} />
        <button type="button" class="btn" onclick={save}>{t('image.save')}</button>
      </div>
      {#if error}<p class="field-error" role="alert">{error}</p>{/if}
    </details>
  {/if}
</section>
