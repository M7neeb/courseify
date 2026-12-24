<script lang="ts">
  // The words of a vocabulary test: its decks with the ways to learn them, or a field to put the list in.
  import { learnProgress } from '../../core/deckLearn.ts';
  import { loadOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { asksWords, decksForTest } from '../../core/testWords.ts';
  import type { Task } from '../../core/types.ts';
  import PasteCards from '../cards/PasteCards.svelte';
  import { openRun } from '../cards/runs.ts';
  import { taskName } from './plan.ts';
  import { t } from '../../i18n/i18n.ts';

  let { task }: { task: Task } = $props();
  void loadOwnCards().catch(() => {});
  const made = $derived(taskName(task));
  const decks = $derived(
    decksForTest(task, made, own.cards).map((name) => {
      const ids = own.cards.filter((c) => c.deck === name).map((c) => c.id);
      const run = openRun(name, ids);
      return { name, n: ids.length, going: run && run.active.length > 0 ? learnProgress(run) : null };
    })
  );
  const enc = encodeURIComponent;
</script>

{#if own.loaded && (decks.length > 0 || asksWords(task))}
  <section class="cf-homework-day cf-test-words" aria-labelledby="plan-words">
    <h2 id="plan-words">{t('testwords.title')}</h2>
    {#each decks as d (d.name)}
      <div class="cf-test-deck">
        <p><a href="#/my-cards/deck/{enc(d.name)}">{d.name}</a> <span class="cf-muted">{d.going ? t('deck.sticks', d.going) : t(d.n === 1 ? 'mycards.countOne' : 'mycards.count', { n: d.n })}</span></p>
        <div class="cf-actions"><a class="cf-btn cf-btn-primary" href="#/my-cards/learn/{enc(d.name)}">{t(d.going ? 'deck.goOn' : 'deck.learn')}</a><a class="cf-btn cf-btn-secondary" href="#/my-cards/test/{enc(d.name)}">{t('deck.test')}</a></div>
      </div>
    {:else}
      <p>{t('testwords.none')} <a href="#/my-cards/ready">{t('ready.see')}</a></p>
      <PasteCards deck={made} fixedDeck label={t('testwords.paste')} />
    {/each}
  </section>
{/if}
