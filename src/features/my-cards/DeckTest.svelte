<script lang="ts">
  // A test on a deck as it is written in class: all words on one page, handed in at the end, with a mark.
  import { tick } from 'svelte';
  import { buildDeckTest, canTest, outcomeOf, specialLetters, startLearn, testPoints, type Direction, type Outcome, type TestItem } from '../../core/deckLearn.ts';
  import { own } from '../../core/ownCardsStore.svelte.ts';
  import { scoreIn } from '../../core/practiceTest.ts';
  import { app, navigate } from '../../core/state.svelte.ts';
  import { number, withUnit } from '../../ui/grades/format.ts';
  import { t } from '../../i18n/i18n.ts';
  import CardFace from '../../ui/cards/CardFace.svelte';
  import AnswerField from './AnswerField.svelte';
  import LetterCheck from './LetterCheck.svelte';
  import { keepRun } from '../../ui/cards/runs.ts';

  let { name }: { name: string } = $props();

  let direction = $state<Direction>('mixed');
  // Whole sentences and formulas are not written in a vocabulary test.
  const cards = $derived(own.cards.filter((c) => c.deck === name && (direction === 'mixed' ? canTest(c, 'front') || canTest(c, 'back') : canTest(c, direction))));
  const byId = $derived(new Map(own.cards.map((c) => [c.id, c])));
  const special = $derived(specialLetters(cards.flatMap((c) => [c.front, c.back])));
  const SIZES = $derived([...new Set([10, 20, 30, cards.length].filter((n) => n <= cards.length))].sort((a, b) => a - b));

  let size = $state(0);
  const count = $derived(SIZES.includes(size) ? size : (SIZES.find((n) => n >= Math.min(20, cards.length)) ?? cards.length));

  let items = $state.raw<TestItem[]>([]);
  let given = $state<Record<string, string>>({});
  let outcomes = $state<Record<string, Outcome>>({});
  let handedIn = $state(false);
  let top = $state<HTMLElement>();
  /** The field written in last. Its letter keys stay, so that nothing moves under the finger on the way to "Hand in". */
  let at = $state(0);

  const other = (x: TestItem) => (x.shows === 'front' ? 'back' : 'front');
  const list = $derived(items.flatMap((x) => (byId.has(x.id) ? [{ ...x, card: byId.get(x.id)! }] : [])));
  const result = $derived(testPoints(list.map((x) => outcomes[x.id] ?? 'wrong')));
  const missed = $derived(list.filter((x) => outcomes[x.id] !== 'right'));
  const written = $derived(list.filter((x) => (given[x.id] ?? '').trim()).length);

  async function begin() {
    const next = buildDeckTest(cards, count, direction);
    given = Object.fromEntries(next.map((x) => [x.id, '']));
    items = next;
    outcomes = {};
    handedIn = false;
    at = 0;
    await tick();
    document.getElementById(`word-${items[0]?.id}`)?.focus();
  }
  async function handIn() {
    outcomes = Object.fromEntries(list.map((x) => [x.id, outcomeOf(given[x.id] ?? '', x.card[other(x)])]));
    handedIn = true;
    await tick();
    top?.focus();
    window.scrollTo({ top: 0 });
  }
  function toNext(i: number) {
    const next = list[i + 1];
    if (next) document.getElementById(`word-${next.id}`)?.focus();
    else document.getElementById('word-hand-in')?.focus();
  }
  function learnMissed() {
    keepRun(name, startLearn(missed.map((x) => x.id), true, true));
    navigate({ name: 'mycards', deck: name, way: 'learn' });
  }
</script>

<section class="cf-exercise cf-mycards-study cf-deck-test">
  <p class="cf-mycards-back"><a href="#/my-cards/deck/{encodeURIComponent(name)}">{name}</a></p>
  <h1>{t('deck.test')}</h1>

  {#if cards.length === 0 && direction === 'mixed'}
    <p>{t('deck.noWords')}</p>
  {:else if items.length === 0}
    <div class="cf-deck-setup">
      <fieldset><legend>{t('deck.howMany')}</legend><div class="cf-deck-choice">{#each SIZES as n (n)}<label><input type="radio" name="size" value={n} checked={count === n} onchange={() => (size = n)} /><span>{n === cards.length ? t('deck.allWords', { n }) : n}</span></label>{/each}</div></fieldset>
      <fieldset><legend>{t('deck.direction')}</legend><div class="cf-deck-choice">{#each ['front', 'back', 'mixed'] as const as d (d)}<label><input type="radio" name="direction" value={d} bind:group={direction} /><span>{t(`deck.direction.${d}`)}</span></label>{/each}</div></fieldset>
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" disabled={cards.length === 0} onclick={begin}>{t('deck.begin')}</button></div>
      <p class="cf-muted cf-small">{t('deck.rules')}</p>
    </div>
  {:else}
    {#if handedIn}
      <div class="cf-deck-result" tabindex="-1" bind:this={top} role="status">
        <p class="cf-deck-mark">{withUnit(scoreIn('marks', result.percent), 'marks')}</p>
        <div><strong>{t('deck.points', { points: number(result.points), total: result.total })}</strong><p class="cf-muted">{t('deck.markNote')}</p></div>
      </div>
      <div class="cf-actions">
        {#if missed.length > 0}<button type="button" class="cf-btn cf-btn-primary" onclick={learnMissed}>{t(missed.length === 1 ? 'deck.learnMissedOne' : 'deck.learnMissed', { n: missed.length })}</button>{/if}
        <button type="button" class="cf-btn cf-btn-secondary" onclick={() => (items = [])}>{t('deck.another')}</button>
      </div>
    {/if}
    <form onsubmit={(e) => { e.preventDefault(); void handIn(); }}>
      <ol class="cf-deck-paper">
        {#each list as x, i (x.id)}
          {@const state = outcomes[x.id]}
          <li class={handedIn ? state : ''}>
            <label for="word-{x.id}"><CardFace card={x.card} side={x.shows} /></label>
            {#if !handedIn}<AnswerField id="word-{x.id}" bind:value={given[x.id]} special={at === i ? special : []} onfocus={() => (at = i)} label={t('deck.answerFor', { word: x.card[x.shows] || t('card.picture') })} onEnter={() => toNext(i)} />
            {:else}
              <div class="cf-deck-answer">
                <LetterCheck given={given[x.id] ?? ''} wanted={x.card[other(x)]} />
                {#if state !== 'right'}<span class="cf-muted cf-small">{(given[x.id] ?? '').trim() ? t('mycards.youWrote', { text: given[x.id]!.trim() }) : t('deck.nothing')}</span>{/if}
              </div>
              <span class="cf-deck-point">{t(`deck.short.${state}`)}</span>
              {#if state !== 'right' && (given[x.id] ?? '').trim()}<button type="button" class="cf-link cf-small" onclick={() => (outcomes[x.id] = 'right')} aria-label={t('deck.countsFor', { word: x.card[x.shows] || t('card.picture') })}>{t('deck.counts')}</button>{/if}
            {/if}
          </li>
        {/each}
      </ol>
      {#if !handedIn}
        <div class="cf-deck-hand">
          <span class="cf-muted">{t('deck.written', { n: written, total: list.length })}</span>
          <button id="word-hand-in" type="submit" class="cf-btn cf-btn-primary">{t('deck.handIn')}</button>
        </div>
      {/if}
    </form>
  {/if}
</section>
