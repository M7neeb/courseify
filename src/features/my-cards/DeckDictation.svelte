<script lang="ts">
  // A deck by ear: the word is said, the learner writes it, and its meaning is shown afterwards.
  import type { Dictated } from '../../core/dictation.ts';
  import { setVoices } from '../../core/ownCards.ts';
  import { changeOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { sayAll } from '../../core/say.ts';
  import Dictation from '../../ui/language/Dictation.svelte';
  import { t } from '../../i18n/i18n.ts';
  import { canDictate, spokenSide, VOICES, voiceName } from './voices.ts';

  let { name }: { name: string } = $props();
  const cards = $derived(own.cards.filter((c) => c.deck === name));
  const side = $derived(spokenSide(cards));
  const lang = $derived((side === 'back' ? cards[0]?.backVoice : cards[0]?.voice) ?? '');
  const items = $derived(side ? cards.filter((c) => canDictate(c[side])).map((c): Dictated => ({ id: c.id, text: sayAll(c[side]), note: c[side === 'front' ? 'back' : 'front'] })) : []);
  let missed = $state.raw<Dictated[] | null>(null);
  let only = $state.raw<string[] | null>(null);
  const list = $derived(only ? items.filter((x) => only!.includes(x.id)) : items);
  let turn = $state(0);

  const speakIn = (code: string) => void changeOwnCards((all) => setVoices(all, name, code, cards[0]?.backVoice ?? ''));

  function again(ids: string[] | null) {
    only = ids;
    missed = null;
    turn += 1;
  }
</script>

<section class="cf-exercise cf-mycards-study">
  <p class="cf-mycards-back"><a href="#/my-cards/deck/{encodeURIComponent(name)}">{name}</a></p>
  <h1>{t('dictation.title')}</h1>
  {#if !side}
    <label class="cf-field cf-dictation-lang"><span>{t('dictation.which')}</span><select value="" onchange={(e) => speakIn(e.currentTarget.value)}><option value="" disabled>{t('dictation.choose')}</option>{#each VOICES as code (code)}<option value={code}>{voiceName(code)}</option>{/each}</select></label>
  {:else if items.length === 0}
    <p>{t('deck.noWords')}</p>
  {:else if missed}
    <div class="cf-mycards-done" role="status">
      <h2>{t('dictation.allDone', { n: list.length })}</h2>
      {#if missed.length > 0}
        <p>{t('deck.hardest')}</p>
        <ul class="cf-word-list">{#each missed as x (x.id)}<li><span dir="auto">{x.text}</span><strong dir="auto">{x.note}</strong></li>{/each}</ul>
      {/if}
      <div class="cf-actions">
        <a class="cf-btn cf-btn-primary" href="#/my-cards/test/{encodeURIComponent(name)}">{t('deck.testNow')}</a>
        {#if missed.length > 0}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => again(missed!.map((x) => x.id))}>{t('deck.hardAgain')}</button>{/if}
        <button type="button" class="cf-btn cf-btn-ghost" onclick={() => again(null)}>{t('deck.fromStart')}</button>
      </div>
    </div>
  {:else}
    {#key turn}<Dictation items={list} {lang} voiceName={lang} once ondone={(x) => (missed = x)} />{/key}
  {/if}
</section>
