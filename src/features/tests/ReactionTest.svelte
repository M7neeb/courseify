<script lang="ts">
  // The reaction test: tap when the dot shows, then tap the side it shows on.
  import { onMount, tick } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { iq, loadIq, saveReaction } from '../../core/iq/iqStore.svelte.ts';
  import { bestReaction, median, REACTION_STUDY, SIDE_TRIES, sides, SIMPLE_TRIES, TOO_EARLY_MS, waitMs, type ReactionRun } from '../../core/tests/reaction.ts';
  import type { TestView } from '../../core/types.ts';
  import { dateText, numberText } from './format.ts';

  let { view, id }: { view?: TestView; id?: string } = $props();
  onMount(() => void loadIq());

  const fast = ['localhost', '127.0.0.1'].includes(location.hostname) && !!(window as unknown as { __iqFast?: boolean }).__iqFast;
  /** The first tries of each round only warm up and are left out. */
  const WARM_UP = fast ? 1 : 2;
  const tries = { simple: fast ? 3 : SIMPLE_TRIES, side: fast ? 4 : SIDE_TRIES };

  let stage = $state<'intro' | 'simple' | 'between' | 'side'>('intro');
  let n = $state(0);
  let dot = $state<'middle' | 'left' | 'right' | null>(null);
  let note = $state<{ text: string; bad: boolean } | null>(null);
  let plan: ('left' | 'right')[] = [];
  let times = { simple: [] as number[], side: [] as number[] };
  let wrong = 0;
  let shownAt = 0;
  let answeredAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const runs = $derived([...(iq.record.reaction ?? [])].sort((a, b) => b.at.localeCompare(a.at)));
  const best = $derived(bestReaction(runs));
  const shown = $derived(view === 'result' ? runs.find((r) => r.id === id) : undefined);
  const total = $derived(stage === 'side' ? tries.side : tries.simple);

  function begin(round: 'simple' | 'side') {
    if (round === 'simple') {
      times = { simple: [], side: [] };
      wrong = 0;
    }
    plan = round === 'side' ? [...sides(WARM_UP, Math.random), ...sides(tries.side, Math.random)] : [];
    n = 0;
    note = null;
    stage = round;
    wait();
  }

  function wait() {
    clearTimeout(timer);
    dot = null;
    shownAt = 0;
    timer = setTimeout(show, fast ? 250 : waitMs(Math.random));
  }

  async function show() {
    note = null;
    shownAt = 0;
    dot = stage === 'side' ? plan[n]! : 'middle';
    await tick();
    // The dot is drawn at the end of this frame; the clock starts with the frame.
    requestAnimationFrame((time) => (shownAt = time));
  }

  function answer(event: Event, side?: 'left' | 'right') {
    if (stage !== 'simple' && stage !== 'side') return;
    // A finger that bounces is not a second answer.
    if (event.timeStamp - answeredAt < 300) return;
    answeredAt = event.timeStamp;
    const ms = event.timeStamp - shownAt;
    if (dot === null || shownAt === 0 || ms < TOO_EARLY_MS) {
      note = { text: t('tests.reaction.early'), bad: true };
      wait();
      return;
    }
    const counts = n >= WARM_UP;
    const right = stage === 'simple' || side === dot;
    if (counts) {
      if (!right) wrong += 1;
      else times[stage].push(ms);
    }
    note = right ? { text: t('tests.reaction.ms', { n: Math.round(ms) }), bad: false } : { text: t('tests.reaction.wrongSide'), bad: true };
    dot = null;
    n += 1;
    if (n < total + WARM_UP) return wait();
    clearTimeout(timer);
    if (stage === 'simple') stage = 'between';
    else finish();
  }

  function finish() {
    stage = 'intro';
    const now = new Date();
    const run: ReactionRun = { id: `r-${now.getTime().toString(36)}`, at: now.toISOString(), simple: median(times.simple), side: median(times.side), wrong };
    void saveReaction(run).then(() => location.replace(`#/tests/reaction/result/${run.id}`));
  }

  function onPointer(event: PointerEvent) {
    if (!event.isPrimary) return;
    event.preventDefault();
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    answer(event, event.clientX < box.left + box.width / 2 ? 'left' : 'right');
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (stage === 'simple' && event.key === ' ') answer(event);
    else if (stage === 'side' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) answer(event, event.key === 'ArrowLeft' ? 'left' : 'right');
    else return;
    event.preventDefault();
  }

  $effect(() => {
    // A dot that shows while the app is in the background would count the time away.
    const onHide = () => {
      if (stage !== 'simple' && stage !== 'side') return;
      if (document.visibilityState === 'hidden') {
        clearTimeout(timer);
        dot = null;
      } else wait();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHide);
    };
  });
</script>

<svelte:window {onkeydown} />

{#if view === 'run'}
  <section class="cf-tests cf-iq-run">
    <div class="cf-iq-bar">
      <span>{t('tests.reaction.title')}</span>
      {#if stage === 'simple' || stage === 'side'}
        <span>{n < WARM_UP ? t('tests.reaction.warmUp') : t('tests.reaction.step', { n: n - WARM_UP + 1, total })}</span>
      {/if}
      <a class="cf-iq-leave" href="#/tests/reaction">{t('tests.speed.stop')}</a>
    </div>
    {#if stage === 'simple' || stage === 'side'}
      <h1 class="cf-iq-ask">{t(stage === 'simple' ? 'tests.reaction.askSimple' : 'tests.reaction.askSide')}</h1>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="cf-react" class:halves={stage === 'side'} data-testid="react" data-dot={dot ?? ''} onpointerdown={onPointer}>
        {#if dot}<span class="cf-react-dot {dot}"></span>{/if}
      </div>
      <p class="cf-react-note" class:bad={note?.bad} role="status">{note?.text ?? ''}</p>
    {:else}
      <div class="cf-iq-part">
        <h1>{t(stage === 'intro' ? 'tests.reaction.round1' : 'tests.reaction.round2')}</h1>
        <p>{t(stage === 'intro' ? 'tests.reaction.round1Text' : 'tests.reaction.round2Text')}</p>
        <div class="cf-iq-actions"><button class="btn primary" type="button" disabled={!iq.loaded} onclick={() => begin(stage === 'intro' ? 'simple' : 'side')}>{t('tests.speed.start')}</button></div>
      </div>
    {/if}
  </section>
{:else}
  <section class="cf-tests">
    <a class="cf-tests-back" href={view === 'result' ? '#/tests/reaction' : '#/tests'}>{view === 'result' ? t('tests.reaction.title') : t('tests.iq.back')}</a>
    {#if view === 'result' && iq.loaded}
      {#if shown}
        <header class="cf-tests-head">
          <p class="cf-tests-meta">{t('tests.reaction.title')}</p>
          <h1>{t('tests.result.title')}</h1>
          <p class="cf-tests-lead">{t('tests.result.taken', { date: dateText(shown.at) })}</p>
        </header>
        <div class="cf-iq-overall">
          <p class="cf-iq-score-unit">{t('tests.reaction.unit')}</p>
          <p class="cf-iq-score" data-testid="reaction-score">{shown.simple}</p>
          <p class="cf-iq-range">{t('tests.reaction.simpleLine')}</p>
        </div>
        <p>{t('tests.reaction.sideLine', { n: shown.side, more: Math.max(0, shown.side - shown.simple) })} {shown.wrong === 0 ? t('tests.reaction.noneWrong') : t(shown.wrong === 1 ? 'tests.reaction.wrongOne' : 'tests.reaction.wrongMany', { n: shown.wrong })}</p>
        {#if runs.length > 1 && best}
          <p>{best.id === shown.id ? t('tests.speed.isBest') : t('tests.reaction.best', { n: best.simple, date: dateText(best.at) })}</p>
        {/if}
        <p class="cf-tests-note">{t('tests.reaction.study', { people: numberText(REACTION_STUDY.people), mean: REACTION_STUDY.mean, low: REACTION_STUDY.mean - REACTION_STUDY.sd, high: REACTION_STUDY.mean + REACTION_STUDY.sd })}</p>
      {:else}
        <h1>{t('tests.result.missing')}</h1>
      {/if}
      <p><a class="btn" href="#/tests/reaction/run">{t('tests.result.again')}</a></p>
    {:else if view !== 'result'}
      <header class="cf-tests-head">
        <h1>{t('tests.reaction.title')}</h1>
        <p class="cf-tests-lead">{t('tests.reaction.lead')}</p>
      </header>
      <h2>{t('tests.iq.howTitle')}</h2>
      <ul class="cf-tests-rules">
        <li>{t('tests.reaction.how1')}</li>
        <li>{t('tests.reaction.how2')}</li>
        <li>{t('tests.reaction.how3')}</li>
        <li>{t('tests.reaction.how4')}</li>
      </ul>
      <div class="cf-tests-go"><a class="btn primary" href="#/tests/reaction/run">{t('tests.iq.start')}</a></div>
      {#if runs.length}
        <h2>{t('tests.speed.runs')}</h2>
        <ul class="cf-tests-history">
          {#each runs as r (r.id)}
            <li>
              <a href="#/tests/reaction/result/{r.id}">{dateText(r.at)}</a>
              <span>{t('tests.reaction.score', { a: r.simple, b: r.side })}</span>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
{/if}
