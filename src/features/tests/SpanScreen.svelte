<script lang="ts">
  // One round of a span task: watch the digits, squares or letters one at a time, then give them
  // back in the order the task asks for. A new component is made for every round.
  import { onDestroy, onMount, untrack } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { expectedReply, nextSequence, readTyped, spanLabel, type SpanState } from '../../core/iq/memory.ts';

  let {
    span,
    first,
    practice = false,
    fast,
    onshow,
    onresult,
    ondone
  }: {
    span: SpanState;
    /** The first round of a task waits for a tap; later rounds start on their own. */
    first: boolean;
    practice?: boolean;
    fast: boolean;
    /** The first item is about to appear. */
    onshow?: () => void;
    onresult: (shown: number[], reply: number[]) => void;
    ondone?: () => void;
  } = $props();

  const digits = $derived(span.kind !== 'spatialSpan');
  const INTRO = { digitForward: 'tests.span.forwardIntro', digitSpan: 'tests.span.digitIntro', spatialSpan: 'tests.span.spatialIntro', letterNumber: 'tests.span.mixedIntro' };
  const LABEL = { digitForward: 'tests.span.forwardLabel', digitSpan: 'tests.span.digitsLabel', spatialSpan: '', letterNumber: 'tests.span.mixedLabel' };
  // Each round is its own component, so the sequence is drawn once.
  const seq = untrack(() => nextSequence(span, Math.random));
  const ON = $derived(fast ? 100 : 1000);
  const OFF = $derived(fast ? 20 : 250);

  let phase = $state<'ready' | 'show' | 'answer' | 'feedback'>('ready');
  let lit = $state<number | null>(null);
  let typed = $state('');
  let taps = $state<number[]>([]);
  let input = $state<HTMLInputElement>();
  let reply = $state<number[]>([]);
  const timers: ReturnType<typeof setTimeout>[] = [];
  onDestroy(() => timers.forEach(clearTimeout));

  function show() {
    if (phase !== 'ready') return;
    phase = 'show';
    onshow?.();
    seq.forEach((v, i) => {
      timers.push(setTimeout(() => (lit = v), i * (ON + OFF) + OFF));
      timers.push(setTimeout(() => (lit = null), i * (ON + OFF) + OFF + ON));
    });
    timers.push(
      setTimeout(() => {
        phase = 'answer';
        queueMicrotask(() => input?.focus());
      }, seq.length * (ON + OFF) + OFF)
    );
  }
  onMount(() => {
    if (!first) timers.push(setTimeout(show, fast ? 30 : 700));
  });

  function submit(e?: Event) {
    e?.preventDefault();
    if (phase !== 'answer') return;
    reply = digits ? readTyped(typed) : taps;
    if (practice) phase = 'feedback';
    else onresult(seq, reply);
  }

  function tap(cell: number) {
    if (phase !== 'answer' || taps.includes(cell)) return;
    taps = [...taps, cell];
    if (taps.length === seq.length) submit();
  }

  const wanted = $derived(expectedReply(span.kind, seq));
  const right = $derived(reply.length === wanted.length && reply.every((v, i) => v === wanted[i]));
  const say = (list: number[]) => list.map((v) => (digits ? spanLabel(v) : String(v + 1))).join(' ');
</script>

<div
  class="cf-iq-span"
  data-testid="iq-span"
  data-kind={span.kind}
  data-trial={practice ? undefined : span.trials.length}
  data-seq={fast ? seq.join(',') : undefined}
>
  <p class="cf-iq-span-length">{t(span.kind === 'letterNumber' ? 'tests.span.mixed' : digits ? 'tests.span.digits' : 'tests.span.squares', { n: seq.length })}</p>

  {#if phase === 'ready'}
    <p>{t(INTRO[span.kind])}</p>
    <button class="btn primary" type="button" onclick={show}>{span.kind === 'letterNumber' ? t('tests.span.showMixed') : digits ? t('tests.span.showDigits') : t('tests.span.showSquares')}</button>
  {:else if digits}
    {#if phase === 'show'}
      <p class="cf-iq-digit" aria-live="off">{lit === null ? '' : spanLabel(lit)}</p>
      <p class="cf-tests-note">{t('tests.span.watch')}</p>
    {:else}
      <form class="cf-iq-span-form" onsubmit={submit}>
        <label class="cf-tests-field">
          <span>{t(LABEL[span.kind])}</span>
          <input bind:this={input} bind:value={typed} type="text" inputmode={span.kind === 'letterNumber' ? 'text' : 'numeric'} autocomplete="off" autocapitalize="characters" spellcheck="false" disabled={phase !== 'answer'} />
        </label>
        {#if phase === 'answer'}<button class="btn primary" type="submit" disabled={!typed.trim()}>{t('tests.span.done')}</button>{/if}
      </form>
    {/if}
  {:else}
    <div class="cf-iq-span-grid" class:showing={phase === 'show'}>
      {#each Array.from({ length: 16 }, (_, i) => i) as cell (cell)}
        <button
          type="button"
          class="cf-iq-span-cell"
          class:lit={lit === cell}
          class:tapped={taps.includes(cell)}
          data-testid="iq-cell"
          aria-label={t('tests.span.cell', { n: cell + 1 })}
          disabled={phase !== 'answer'}
          onclick={() => tap(cell)}
        >
          {#if taps.includes(cell)}<span aria-hidden="true">{taps.indexOf(cell) + 1}</span>{/if}
        </button>
      {/each}
    </div>
    {#if phase === 'show'}
      <p class="cf-tests-note">{t('tests.span.watch')}</p>
    {:else if phase === 'answer'}
      <p class="cf-tests-note">{t('tests.span.tapNow')}</p>
      <div class="cf-iq-actions">
        <button class="btn" type="button" disabled={!taps.length} onclick={() => (taps = [])}>{t('tests.span.clear')}</button>
        <button class="btn primary" type="button" disabled={!taps.length} onclick={() => submit()}>{t('tests.span.done')}</button>
      </div>
    {/if}
  {/if}

  {#if phase === 'feedback'}
    <div class="cf-iq-explain" data-testid="iq-explain" aria-live="polite">
      <p><strong>{right ? t('tests.run.right') : t('tests.run.notQuite')}</strong> {t(span.kind === 'digitForward' ? 'tests.explain.forward' : 'tests.explain.memory', { shown: say(seq), reversed: say(wanted) })}</p>
      <p class="cf-tests-note">{t('tests.run.afterPractice')}</p>
      <button class="btn primary" type="button" onclick={ondone}>{t('tests.run.startRealMemory')}</button>
    </div>
  {/if}
</div>
