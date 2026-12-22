<script lang="ts">
  // One puzzle on screen. Real puzzles run against their time limit, can be skipped, and give no
  // feedback. The practice puzzle has no clock and explains itself after the pick.
  import { onMount } from 'svelte';
  import { t, tIn } from '../../i18n/i18n.ts';
  import type { BankItem, ItemType } from '../../core/iq/types.ts';
  import { decodeKey } from '../../core/iq/key.ts';
  import Grid from './puzzles/Grid.svelte';
  import Odd from './puzzles/Odd.svelte';
  import Series from './puzzles/Series.svelte';
  import Balance from './puzzles/Balance.svelte';
  import Rotation from './puzzles/Rotation.svelte';
  import CubeNet from './puzzles/CubeNet.svelte';
  import Words from './puzzles/Words.svelte';
  import Overlay from './puzzles/Overlay.svelte';
  import Fold from './puzzles/Fold.svelte';
  import Steps from './puzzles/Steps.svelte';
  import NumberGrid from './puzzles/NumberGrid.svelte';

  let {
    item,
    practice,
    shownAt,
    limitMs,
    countdownMs,
    lang,
    onanswer,
    ondone
  }: {
    item: BankItem;
    practice: boolean;
    shownAt: number;
    limitMs: number;
    /** The countdown shows once this little time is left. */
    countdownMs: number;
    lang: 'en' | 'de';
    onanswer: (itemId: string, choice: number | null, timedOut: boolean) => void;
    ondone: () => void;
  } = $props();

  const VIEWS: Partial<Record<ItemType, typeof Grid>> = { grid: Grid, odd: Odd, series: Series, balance: Balance, rotation: Rotation, cubeNet: CubeNet, overlay: Overlay, fold: Fold, steps: Steps, numberGrid: NumberGrid, analogy: Words, vocab: Words };
  const View = $derived(VIEWS[item.type]!);

  let picked = $state<number | null>(null);
  let sent = false;
  let now = $state(Date.now());
  const left = $derived(Math.max(0, limitMs - (now - shownAt)));
  onMount(() => {
    if (practice) return;
    const clock = setInterval(() => (now = Date.now()), 200);
    return () => clearInterval(clock);
  });

  function send(choice: number | null, timedOut: boolean) {
    if (sent) return;
    sent = true;
    onanswer(item.id, choice, timedOut);
  }

  $effect(() => {
    if (!practice && left === 0) send(null, true);
  });

  function pick(i: number) {
    if (practice) {
      if (picked === null) picked = i;
      return;
    }
    picked = i;
    send(i, false);
  }

  const right = $derived(practice && picked !== null ? decodeKey(item.id, item.key) : null);
  const EXPLAIN: Partial<Record<ItemType, string>> = { grid: 'tests.explain.grid', series: 'tests.explain.series', rotation: 'tests.explain.rotation' };
  const explanation = $derived(item.part === 'words' ? tIn(lang, 'tests.explain.words') : t(EXPLAIN[item.type] ?? ''));
</script>

<div class="cf-iq-puzzle" data-testid="iq-puzzle" data-type={item.type} data-practice={String(practice)}>
  <div class="cf-iq-ask-row">
    <h1 class="cf-iq-ask" lang={item.part === 'words' ? lang : undefined}>{item.part === 'words' ? tIn(lang, 'tests.ask.' + item.type) : t('tests.ask.' + item.type)}</h1>
    {#if !practice && left <= countdownMs}
      <p class="cf-iq-countdown" data-testid="iq-countdown" role="timer">{t('tests.run.secondsLeft', { n: Math.ceil(left / 1000) })}</p>
    {/if}
  </div>

  <View {item} {picked} correct={right} disabled={practice && picked !== null} onpick={pick} />

  {#if practice && picked !== null}
    <div class="cf-iq-explain" data-testid="iq-explain" aria-live="polite">
      <p><strong>{picked === right ? t('tests.run.right') : t('tests.run.wrong')}</strong> {explanation}</p>
      <p class="cf-tests-note">{t('tests.run.afterPractice')}</p>
      <button class="btn primary" type="button" onclick={ondone}>{t('tests.run.startReal')}</button>
    </div>
  {:else if !practice}
    <div class="cf-iq-actions">
      <button class="btn" type="button" onclick={() => send(null, false)}>{t('tests.run.skip')}</button>
    </div>
  {/if}
</div>
