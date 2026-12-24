<script lang="ts">
  // The picture of one side of a card: take or pick one, see it, take it away.
  import { newPhotoId } from '../../core/photos.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { storage } from '../../core/storage.ts';
  import { t } from '../../i18n/i18n.ts';
  import NavIcon from '../NavIcon.svelte';
  import Picture from '../photos/Picture.svelte';
  import { smallPhoto } from '../picture.ts';

  let { id = $bindable(), busy = $bindable(false), label, big = false }: { id: string | undefined; busy?: boolean; label: string; /** The first step of a page, not a small extra. */ big?: boolean } = $props();
  let input = $state<HTMLInputElement>();

  export async function take(file: Blob | null | undefined) {
    if (!file) return;
    busy = true;
    try {
      const made = newPhotoId();
      await storage.savePhoto(made, await smallPhoto(file));
      id = made;
    } catch {
      showToast(t('ask.photoBad'));
    } finally {
      busy = false;
      if (input) input.value = '';
    }
  }
</script>

{#if id}
  <div class="cf-pic-field"><Picture {id} alt={label} /><button type="button" class="cf-photo-remove" aria-label={t('card.pictureGone', { side: label })} onclick={() => (id = undefined)}><NavIcon name="close" size={16} /></button></div>
{:else}
  <button type="button" class={big ? 'cf-btn cf-btn-primary cf-photo-add' : 'cf-link cf-pic-add'} aria-label={t('card.pictureAdd', { side: label })} disabled={busy} onclick={() => input?.click()}><NavIcon name="camera" size={big ? 22 : 18} /><span>{t(big ? 'card.pickPicture' : 'card.picture')}</span></button>
{/if}
<input type="file" accept="image/*" hidden bind:this={input} onchange={(e) => void take(e.currentTarget.files?.[0])} />
