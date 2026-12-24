<script lang="ts">
  // Taking a test: part intro, practice, the puzzles or span rounds, a break, the next part.
  // Every answer is saved at once, so closing the app loses nothing; the puzzle that was on screen
  // counts as skipped on return.
  import { stillHere } from '../../core/state.svelte.ts';
  import { onMount } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { iq, loadIq, saveAttempt } from '../../core/iq/iqStore.svelte.ts';
  import {
    answer,
    answerSpan,
    currentItemId,
    currentSpanKind,
    finishPractice,
    noteTabSwitch,
    partLength,
    partNumber,
    resume,
    showItem,
    showSpan,
    timeLimitMs,
    unfinishedAttempt,
    type IqAttempt
  } from '../../core/iq/attempt.ts';
  import { loadBank } from '../../core/iq/bank.ts';
  import { startSpan } from '../../core/iq/memory.ts';
  import { PLANS, type TestId } from '../../core/iq/plans.ts';
  import type { FormPart } from '../../core/iq/form.ts';
  import type { IqPart } from '../../core/iq/types.ts';
  import PartIntro from './PartIntro.svelte';
  import PauseScreen from './PauseScreen.svelte';
  import PuzzleScreen from './PuzzleScreen.svelte';
  import SpanScreen from './SpanScreen.svelte';

  let { test }: { test: TestId } = $props();
  const minutes = (p: IqPart) => PLANS[test].minutes[p] ?? 0;
  // End-to-end tests set this to get through the test quickly. It also puts the answers of the span
  // rounds on the page, so it only works on a local server.
  const fast = ['localhost', '127.0.0.1'].includes(location.hostname) && !!(window as unknown as { __iqFast?: boolean }).__iqFast;

  const bank = loadBank();
  // The next puzzle prefers ones this device hasn't shown.
  const seen = () => new Set(iq.record.seen);
  const byId = new Map(bank.map((i) => [i.id, i]));

  let a = $state<IqAttempt>();
  let stage = $state<'loading' | 'intro' | 'practice' | 'run' | 'pause'>('loading');

  async function commit(next: IqAttempt) {
    a = next;
    await saveAttempt(next);
  }

  onMount(async () => {
    const here = stillHere();
    await loadIq();
    const open = unfinishedAttempt(iq.record.attempts, test);
    if (!open) {
      if (here()) location.hash = `#/tests/${test}`;
      return;
    }
    await commit(resume(open, bank, seen()));
    stage = a!.current && a!.practiceDone.includes(a!.current.part) ? 'run' : 'intro';
  });

  const part = $derived(a?.current?.part);
  const itemId = $derived(a && stage === 'run' ? currentItemId(a) : null);
  const spanKind = $derived(a && stage === 'run' ? currentSpanKind(a) : null);
  const practiceItem = $derived(a && part && part !== 'memory' ? byId.get(a.form.parts[part as FormPart].practice) : undefined);

  // A puzzle counts from the moment it is on screen, and that moment is saved for a reload.
  $effect(() => {
    if (a && itemId && a.openItem?.id !== itemId) void commit(showItem(a, itemId, Date.now()));
  });

  // A switch counts when someone leaves mid-puzzle and comes back. Closing the app is allowed, and
  // looks the same as leaving until the page is shown again, so nothing is counted on the way out.
  let leftMidPuzzle = false;
  $effect(() => {
    const onChange = () => {
      if (document.visibilityState === 'hidden') {
        leftMidPuzzle = !!a && !a.finishedAt && stage === 'run';
      } else if (leftMidPuzzle) {
        leftMidPuzzle = false;
        if (a && !a.finishedAt) void commit(noteTabSwitch(a));
      }
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  });

  // Keep the screen on during puzzles, so a phone locking itself on a long one isn't taken for leaving.
  $effect(() => {
    if (stage !== 'run' || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const take = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (stopped) return void l.release();
          void lock?.release();
          lock = l;
        },
        () => {}
      );
    };
    take();
    // The browser drops the lock whenever the page is hidden.
    document.addEventListener('visibilitychange', take);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', take);
      void lock?.release();
    };
  });

  /** Saves the next state. A new part starts with the break, or in the short test with its intro. */
  async function step(next: IqAttempt) {
    if (next.current && next.current.part !== a!.current!.part) stage = test === 'short' ? 'intro' : 'pause';
    await commit(next);
  }

  async function onAnswer(id: string, choice: number | null, timedOut: boolean) {
    if (!a || id !== currentItemId(a)) return;
    await step(answer(a, bank, choice, Date.now(), timedOut, seen()));
  }

  async function onSpan(shown: number[], reply: number[]) {
    if (!a) return;
    await step(answerSpan(a, bank, shown, reply, Date.now(), seen()));
  }

  async function endPractice() {
    const next = finishPractice(a!, part!);
    stage = 'run';
    await commit(next);
  }
</script>

<section class="cf-tests cf-iq-run">
  {#if !a || stage === 'loading'}
    <p class="cf-tests-note">{t('tests.run.loading')}</p>
  {:else if a.finishedAt}
    <div class="cf-iq-part" data-testid="iq-done">
      <h1>{t('tests.done.title')}</h1>
      <p class="cf-tests-lead">{t('tests.done.text')}</p>
      <a class="btn primary" href="#/tests/{test}/result/{encodeURIComponent(a.id)}">{t('tests.done.see')}</a>
    </div>
  {:else if part}
    {#if stage === 'practice' || stage === 'run'}
    <header class="cf-iq-bar">
      <span>{a.partOrder.length > 1 ? `${t('tests.run.partOf', { n: partNumber(a), total: a.partOrder.length })} · ${t('tests.part.' + part)}` : t(`tests.${test}.title`)}</span>
      {#if stage === 'practice'}
        <span>{t('tests.run.practice')}</span>
      {:else if stage === 'run' && itemId}
        <span data-testid="iq-counter">{t('tests.run.counter', { n: a.current!.index + 1, total: partLength(a, part as FormPart) })}</span>
      {/if}
      <a class="cf-iq-leave" href="#/tests/{test}">{t('tests.run.leave')}</a>
    </header>
    {/if}

    {#if stage === 'pause'}
      <PauseScreen done={partNumber(a) - 1} total={a.partOrder.length} next={part} minutes={minutes(part)} ongo={() => (stage = 'intro')} />
    {:else if stage === 'intro'}
      <PartIntro {test} {part} n={partNumber(a)} total={a.partOrder.length} minutes={minutes(part)} lang={a.lang} onpractice={() => (stage = 'practice')} />
    {:else if stage === 'practice'}
      {#if part === 'memory'}
        <SpanScreen span={{ ...startSpan(PLANS[test].spans[0]), length: 2 }} first practice {fast} onresult={() => {}} ondone={endPractice} />
      {:else if practiceItem}
        {#key practiceItem.id}
          <PuzzleScreen item={practiceItem} practice shownAt={Date.now()} limitMs={Infinity} countdownMs={0} lang={a.lang} onanswer={() => {}} ondone={endPractice} />
        {/key}
      {/if}
    {:else if itemId && byId.has(itemId)}
      {@const item = byId.get(itemId)!}
      {#key itemId}
        <PuzzleScreen
          {item}
          practice={false}
          shownAt={a.openItem?.id === itemId ? a.openItem.shownAt : Date.now()}
          limitMs={fast ? 3000 : timeLimitMs(item)}
          countdownMs={fast ? 2000 : 10_000}
          lang={a.lang}
          onanswer={onAnswer}
          ondone={() => {}}
        />
      {/key}
    {:else if spanKind}
      {@const span = a.spans[spanKind]!}
      {#key `${spanKind}-${span.trials.length}`}
        <SpanScreen {span} first={span.trials.length === 0} {fast} onshow={() => void commit(showSpan(a!))} onresult={onSpan} />
      {/key}
    {/if}
  {/if}
</section>
