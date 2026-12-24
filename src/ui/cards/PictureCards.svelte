<script lang="ts">
  // Cards from one picture: pick it, cover what should be asked, save. The same for changing them later.
  import { boxesOf, coverGroup, saveCovers, type CoverBox } from '../../core/cardPictures.ts';
  import { changeOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import CoverEditor from './CoverEditor.svelte';
  import PictureField from './PictureField.svelte';

  let { deck: start = '', fixedDeck = false, photo: given, ondone }: { deck?: string; fixedDeck?: boolean; /** A picture that has its cards already. */ photo?: string; ondone?: (/** Where they were saved; nothing when it was left. */ deck?: string) => void } = $props();

  // svelte-ignore state_referenced_locally
  const group = given ? coverGroup(own.cards, given, start || (own.cards.find((c) => c.covers && c.picture === given)?.deck ?? '')) : [];
  const known = group.length > 0;
  let open = $state(false);
  // svelte-ignore state_referenced_locally
  let photo = $state<string | undefined>(given);
  let boxes = $state<CoverBox[]>(boxesOf(group));
  let note = $state(group[0]?.front ?? '');
  // svelte-ignore state_referenced_locally
  let deck = $state(group[0]?.deck ?? start);
  let busy = $state(false);

  async function save() {
    if (!photo) return;
    const name = deck.trim() || t('mycards.defaultDeck');
    const [picture, list, text] = [photo, $state.snapshot(boxes) as CoverBox[], note];
    try {
      await changeOwnCards((all) => saveCovers(all, picture, name, list, text));
    } catch {
      return showToast(t('mycards.blocked'));
    }
    showToast(known ? t('settings.saved') : t(list.length === 1 ? 'mycards.addedOne' : 'mycards.addedMany', { n: list.length, deck: name }));
    if (!given) {
      photo = undefined;
      boxes = [];
      note = '';
      open = false;
    }
    ondone?.(name);
  }
</script>

{#snippet editor()}
  <div class="cf-newcard">
    {#if !photo}
      <p>{t('covers.intro')}</p>
      <div class="cf-actions"><PictureField bind:id={photo} bind:busy label={t('card.picture')} big /></div>
    {:else}
      {#key photo}<CoverEditor {photo} bind:boxes />{/key}
      <label class="cf-field"><span>{t('covers.note')}</span><input type="text" maxlength="160" autocomplete="off" placeholder={t('covers.noteHint')} bind:value={note} /></label>
      <div class="cf-newcard-end">
        {#if !fixedDeck && !known}<label class="cf-field"><span>{t('mycards.deck')}</span><input type="text" maxlength="80" autocomplete="off" bind:value={deck} placeholder={t('mycards.defaultDeck')} /></label>{/if}
        <button type="button" class="cf-btn cf-btn-ghost" onclick={() => (given ? ondone?.() : ((photo = undefined), (boxes = [])))}>{t('common.cancel')}</button>
        <button type="button" class="cf-btn cf-btn-primary" disabled={boxes.length === 0} onclick={save}>{known ? t('common.save') : t(boxes.length === 1 ? 'covers.saveOne' : 'covers.save', { n: boxes.length })}</button>
      </div>
    {/if}
  </div>
{/snippet}

{#if given}{@render editor()}
{:else}<details class="cf-mycards-paste" bind:open><summary>{t('covers.title')}</summary>{@render editor()}</details>{/if}
