<script lang="ts">
  // Write one card: front, back and the deck it goes into. Used on My cards and under a lesson.
  import { addOwnCards, loadOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { deck: start = '', fixedDeck = false }: { deck?: string; fixedDeck?: boolean } = $props();

  const uid = $props.id();
  let front = $state('');
  let back = $state('');
  // svelte-ignore state_referenced_locally
  let deck = $state(start);
  let frontField = $state<HTMLTextAreaElement>();
  let saving = $state(false);

  void loadOwnCards().catch(() => {});
  const decks = $derived([...new Set(own.cards.map((c) => c.deck))].sort((a, b) => a.localeCompare(b)));
  const ready = $derived(front.trim() !== '' && back.trim() !== '' && !saving);

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (!ready) return;
    saving = true;
    const name = deck.trim() || t('mycards.defaultDeck');
    const sent = { front, back };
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
    deck = name;
    frontField?.focus();
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) (event.currentTarget as HTMLElement).closest('form')?.requestSubmit();
  }
</script>

<form class="cf-newcard" onsubmit={add}>
  <label class="cf-field" for="{uid}-front">
    <span>{t('flashcards.front')}</span>
    <textarea id="{uid}-front" rows="2" bind:this={frontField} bind:value={front} placeholder={t('mycards.frontHint')} onkeydown={onKey}></textarea>
  </label>
  <label class="cf-field" for="{uid}-back">
    <span>{t('flashcards.back')}</span>
    <textarea id="{uid}-back" rows="2" bind:value={back} placeholder={t('mycards.backHint')} onkeydown={onKey}></textarea>
  </label>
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
