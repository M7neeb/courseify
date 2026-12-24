<script lang="ts">
  // Write one card: front, back and the deck it goes into. Used on My cards and under a lesson.
  import { addOwnCards, loadOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import PictureField from './PictureField.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { deck: start = '', fixedDeck = false }: { deck?: string; fixedDeck?: boolean } = $props();

  const uid = $props.id();
  let front = $state('');
  let back = $state('');
  // svelte-ignore state_referenced_locally
  let deck = $state(start);
  let frontField = $state<HTMLTextAreaElement>();
  let saving = $state(false);
  let picture = $state<string>();
  let backPicture = $state<string>();
  let busy = $state(false);
  let backBusy = $state(false);
  let frontPic = $state<PictureField>();
  let backPic = $state<PictureField>();

  void loadOwnCards().catch(() => {});
  const decks = $derived([...new Set(own.cards.map((c) => c.deck))].sort((a, b) => a.localeCompare(b)));
  const ready = $derived((front.trim() !== '' || picture !== undefined) && (back.trim() !== '' || backPicture !== undefined) && !saving && !busy && !backBusy);

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (!ready) return;
    saving = true;
    const name = deck.trim() || t('mycards.defaultDeck');
    const sent = { front, back, picture, backPicture };
    let added: number;
    try {
      ({ added } = await addOwnCards([sent], name));
    } catch {
      showToast(t('mycards.blocked'));
      return;
    } finally {
      saving = false;
    }
    if (added === 0) {
      showToast(t('mycards.known', { deck: name }));
      return;
    }
    showToast(t('mycards.addedOne', { deck: name }));
    // What was typed for the next card meanwhile stays.
    if (front === sent.front) front = '';
    if (back === sent.back) back = '';
    if (picture === sent.picture) picture = undefined;
    if (backPicture === sent.backPicture) backPicture = undefined;
    deck = name;
    frontField?.focus();
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) (event.currentTarget as HTMLElement).closest('form')?.requestSubmit();
  }

  /** A picture out of the clipboard goes onto the side it is pasted into. */
  function onPaste(event: ClipboardEvent, field: PictureField | undefined) {
    const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
    if (!file) return;
    event.preventDefault();
    void field?.take(file);
  }
</script>

<form class="cf-newcard" onsubmit={add}>
  <div class="cf-side"><label class="cf-field" for="{uid}-front">
    <span>{t('flashcards.front')}</span>
    <textarea id="{uid}-front" rows="2" bind:this={frontField} bind:value={front} placeholder={t('mycards.frontHint')} onkeydown={onKey} onpaste={(e) => onPaste(e, frontPic)}></textarea>
  </label>
  <PictureField bind:this={frontPic} bind:id={picture} bind:busy label={t('flashcards.front')} /></div>
  <div class="cf-side"><label class="cf-field" for="{uid}-back">
    <span>{t('flashcards.back')}</span>
    <textarea id="{uid}-back" rows="2" bind:value={back} placeholder={t('mycards.backHint')} onkeydown={onKey} onpaste={(e) => onPaste(e, backPic)}></textarea>
  </label>
  <PictureField bind:this={backPic} bind:id={backPicture} bind:busy={backBusy} label={t('flashcards.back')} /></div>
  <div class="cf-newcard-end">
    {#if !fixedDeck}
      <label class="cf-field" for="{uid}-deck">
        <span>{t('mycards.deck')}</span>
        <input id="{uid}-deck" type="text" maxlength="80" list="{uid}-decks" autocomplete="off" bind:value={deck} placeholder={t('mycards.defaultDeck')} />
      </label>
      <datalist id="{uid}-decks">{#each decks as d (d)}<option value={d}></option>{/each}</datalist>
    {/if}
    <button type="submit" class="cf-btn cf-btn-primary" disabled={!ready}>{t('mycards.add')}</button>
  </div>
</form>
