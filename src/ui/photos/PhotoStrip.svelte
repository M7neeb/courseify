<script lang="ts">
  // The photos of a note or a task. A tap shows one in full, another tap in its real size.
  import { t } from '../../i18n/i18n.ts';
  import { photoUrl } from './load.ts';
  import NavIcon from '../NavIcon.svelte';

  let { ids, onremove, deck = '' }: { ids: readonly string[]; onremove?: (id: string) => void; /** Where cards made of a photo go, usually its subject. */ deck?: string } = $props();

  let urls = $state<Record<string, string>>({});
  let missing = $state<Record<string, boolean>>({});
  let big = $state('');
  let real = $state(false);
  let dialog = $state<HTMLDialogElement>();

  $effect(() => {
    let gone = false;
    const made: string[] = [];
    for (const id of ids) {
      void (async () => {
        const url = await photoUrl(id);
        if (gone) return void (url && URL.revokeObjectURL(url));
        if (!url) return void (missing[id] = true);
        made.push(url);
        urls[id] = url;
        missing[id] = false;
      })();
    }
    return () => {
      gone = true;
      for (const url of made) URL.revokeObjectURL(url);
    };
  });

  function show(id: string) {
    big = id;
    real = false;
    dialog?.showModal();
  }
</script>

<ul class="cf-photos">
  {#each ids as id, i (id)}
    <li>
      {#if urls[id]}
        <button type="button" class="cf-photo" aria-label={t('photo.open', { n: i + 1 })} onclick={() => show(id)}><img src={urls[id]} alt="" /></button>
      {:else}
        <span class="cf-photo empty">{missing[id] ? t('photo.missing') : ''}</span>
      {/if}
      {#if onremove}<button type="button" class="cf-photo-remove" aria-label={t('photo.remove', { n: i + 1 })} onclick={() => onremove(id)}><NavIcon name="close" size={16} /></button>{/if}
    </li>
  {/each}
</ul>

<dialog bind:this={dialog} class="cf-photo-big" aria-label={t('photo.title')} onclose={() => (big = '')}>
  {#if big && urls[big]}
    <button type="button" class="cf-photo-page" class:real aria-label={t(real ? 'photo.fit' : 'photo.zoom')} onclick={() => (real = !real)}><img src={urls[big]} alt={t('photo.title')} /></button>
    {#if !onremove}<a class="cf-btn cf-btn-primary cf-photo-cards" href="#/my-cards/picture/{big}{deck ? `/${encodeURIComponent(deck)}` : ''}" onclick={() => dialog?.close()}><NavIcon name="cards" size={20} />{t('covers.fromPhoto')}</a>{/if}
    <button type="button" class="cf-icon-btn cf-photo-close" aria-label={t('shell.close')} onclick={() => dialog?.close()}><NavIcon name="close" /></button>
  {/if}
</dialog>
