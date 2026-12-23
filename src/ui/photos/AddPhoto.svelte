<script lang="ts">
  // The camera button: takes a photo or picks pictures, and keeps them small.
  import { MAX_PHOTOS, newPhotoId } from '../../core/photos.ts';
  import { storage } from '../../core/storage.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import NavIcon from '../NavIcon.svelte';
  import { smallPhoto } from '../picture.ts';

  /** `busy` while a picture is being made small: saving must wait for it. */
  let { ids = $bindable(), busy = $bindable(false), label = false }: { ids: string[]; busy?: boolean; label?: boolean } = $props();
  let input = $state<HTMLInputElement>();

  async function add(files: FileList | null) {
    const picked = [...(files ?? [])].slice(0, MAX_PHOTOS - ids.length);
    busy = true;
    try {
      for (const file of picked) {
        const id = newPhotoId();
        await storage.savePhoto(id, await smallPhoto(file));
        ids = [...ids, id];
      }
    } catch {
      showToast(t('ask.photoBad'));
    } finally {
      busy = false;
      if (input) input.value = '';
    }
  }
</script>

{#if ids.length < MAX_PHOTOS}
  <button type="button" class={label ? 'cf-btn cf-btn-secondary cf-photo-add' : 'cf-icon-btn cf-photo-add'} aria-label={label ? undefined : t('photo.add')} title={label ? undefined : t('photo.add')} disabled={busy} onclick={() => input?.click()}><NavIcon name="camera" />{#if label}<span>{t('photo.short')}</span>{/if}</button>
{/if}
<input type="file" accept="image/*" multiple hidden bind:this={input} onchange={(e) => void add(e.currentTarget.files)} />
