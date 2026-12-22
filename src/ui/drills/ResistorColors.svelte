<script lang="ts">
  // Resistor colour codes: read the bands, or find the bands for a value. The second tab looks up
  // a real resistor: set its bands and read the value.
  import { tick, untrack } from 'svelte';
  import type { Level } from '../../core/drills.ts';
  import { allowedColors, COLORS, digitOf, ohmsText, parseOhms, readBands, resistorTask, toleranceOf, valueLines, type Band } from '../../core/resistor.ts';
  import { recordActivity } from '../../core/state.svelte.ts';
  import { playCorrect, playWrong } from '../sound.ts';
  import { tIn } from '../../i18n/i18n.ts';

  let { level, lang, sounds = false, onResult }: { level: Level; lang: string; sounds?: boolean; onResult?: (r: { firstTry: boolean; solved: boolean }) => void } = $props();

  const tr = (key: string, vars: Record<string, string | number> = {}) => tIn(lang, key, vars);
  const HEX: Record<Band, string> = { black: '#1b1b1b', brown: '#7b4522', red: '#cf3527', orange: '#ee8317', yellow: '#f3d22b', green: '#2e9a4c', blue: '#2c5fc4', violet: '#8748bd', grey: '#8b8e94', white: '#f7f7f4', gold: '#b8902c', silver: '#c5c9ce' };

  let mode = $state<'practise' | 'lookup'>('practise');
  let task = $state.raw(untrack(() => resistorTask(Math.random, level)));
  let given = $state('');
  let picked = $state<(Band | null)[]>([]);
  let place = $state(0);
  let phase = $state<'asking' | 'unclear' | 'wrong' | 'right' | 'shown'>('asking');
  let tries = $state(0);
  let input = $state<HTMLInputElement>();
  let nextButton = $state<HTMLButtonElement>();

  let mine = $state<Band[]>(['yellow', 'violet', 'red', 'gold']);
  let minePlace = $state(0);
  const found = $derived(readBands(mine));

  const over = $derived(phase === 'right' || phase === 'shown');
  const picking = $derived(level === 3);
  const work = $derived(valueLines(task.bands));

  function fresh() {
    task = resistorTask(Math.random, level);
    given = '';
    picked = task.bands.map(() => null);
    place = 0;
    phase = 'asking';
    tries = 0;
  }
  async function next() {
    fresh();
    await tick();
    input?.focus();
  }
  let started = '';
  $effect(() => {
    const key = String(level);
    if (started !== key) untrack(fresh);
    started = key;
  });

  function pick(color: Band) {
    if (over) return;
    picked[place] = color;
    phase = 'asking';
    const open = picked.findIndex((b) => b === null);
    if (open >= 0) place = open;
  }

  async function check(event?: Event) {
    event?.preventDefault();
    if (over) return;
    let right: boolean;
    if (picking) {
      if (picked.some((b) => b === null)) return;
      right = picked.every((b, i) => b === task.bands[i]);
    } else {
      const ohms = parseOhms(given, lang);
      if (ohms === null) {
        phase = 'unclear';
        return;
      }
      right = ohms === task.ohms;
    }
    tries += 1;
    if (!right) {
      phase = 'wrong';
      if (sounds) playWrong();
      return;
    }
    phase = 'right';
    if (sounds) playCorrect();
    void recordActivity('correct');
    onResult?.({ firstTry: tries === 1, solved: true });
    await tick();
    nextButton?.focus();
  }

  async function show() {
    phase = 'shown';
    if (picking) picked = [...task.bands];
    onResult?.({ firstTry: false, solved: false });
    await tick();
    nextButton?.focus();
  }

  function setCount(n: 4 | 5) {
    if (mine.length === n) return;
    mine = n === 5 ? [mine[0]!, mine[1]!, 'black', mine[2]!, 'brown'] : [mine[0]!, mine[1]!, mine[3]!, 'gold'];
    minePlace = 0;
  }
  function setMine(color: Band) {
    mine[minePlace] = color;
    if (minePlace < mine.length - 1) minePlace += 1;
  }

  const name = (b: Band) => tr(`resistor.${b}`);
  const placeName = (count: number, i: number) => (i === count - 1 ? tr('resistor.tolerance') : i === count - 2 ? tr('resistor.factor') : tr('resistor.digit', { n: i + 1 }));
  /** Where the bands sit on the drawing; the tolerance stands apart from the rest. */
  const x = (count: number, i: number) => (i === count - 1 ? 206 : 74 + i * (count === 5 ? 27 : 34));
</script>

{#snippet drawing(bands: readonly (Band | null)[])}
  <svg class="resistor" viewBox="0 0 300 84" role="img" aria-label={tr('resistor.picture', { bands: bands.map((b) => (b ? name(b) : tr('resistor.open'))).join(', ') })}>
    <path d="M0 42H48M252 42H300" stroke="#9a9da3" stroke-width="6" />
    <path d="M56 12h26c9 0 9 7 18 7h100c9 0 9-7 18-7h26q12 0 12 12v36q0 12-12 12h-26c-9 0-9-7-18-7H100c-9 0-9 7-18 7H56q-12 0-12-12V24q0-12 12-12Z" fill="#dcc59b" stroke="#a78f62" />
    {#each bands as b, i (i)}
      {@const wide = x(bands.length, i) < 86 || x(bands.length, i) > 200}
      <rect x={x(bands.length, i)} y={wide ? 12.5 : 19.5} width="14" height={wide ? 59 : 45} fill={b ? HEX[b] : 'none'} stroke={b ? 'rgb(0 0 0 / 0.35)' : '#6d5b38'} stroke-dasharray={b ? undefined : '3 3'} />
    {/each}
  </svg>
{/snippet}

{#snippet slots(bands: readonly (Band | null)[], at: number, choose: (i: number) => void)}
  <div class="resistor-slots" role="group" aria-label={tr('resistor.bands')}>
    {#each bands as b, i (i)}
      <button type="button" aria-pressed={at === i} onclick={() => choose(i)}>
        <span class="resistor-chip" style:background={b ? HEX[b] : 'transparent'}></span>
        <span class="small">{placeName(bands.length, i)}</span>
        <span>{b ? name(b) : '?'}</span>
      </button>
    {/each}
  </div>
{/snippet}

{#snippet palette(count: number, at: number, choose: (c: Band) => void)}
  <div class="resistor-palette" role="group" aria-label={tr('resistor.colorsFor', { place: placeName(count, at) })}>
    {#each COLORS as c (c)}
      <button type="button" disabled={!allowedColors(count, at).includes(c)} onclick={() => choose(c)}>
        <span class="resistor-chip" style:background={HEX[c]}></span>{name(c)}
      </button>
    {/each}
  </div>
{/snippet}

<div class="cf-segmented resistor-mode" role="group" aria-label={tr('resistor.mode')}>
  <button type="button" aria-pressed={mode === 'practise'} onclick={() => (mode = 'practise')}>{tr('resistor.practise')}</button>
  <button type="button" aria-pressed={mode === 'lookup'} onclick={() => (mode = 'lookup')}>{tr('resistor.lookup')}</button>
</div>

{#if mode === 'lookup'}
  <div class="drill-card">
    <div class="cf-segmented" role="group" aria-label={tr('resistor.count')}>
      <button type="button" aria-pressed={mine.length === 4} onclick={() => setCount(4)}>{tr('resistor.four')}</button>
      <button type="button" aria-pressed={mine.length === 5} onclick={() => setCount(5)}>{tr('resistor.five')}</button>
    </div>
    {@render drawing(mine)}
    <p class="resistor-value" aria-live="polite" data-testid="resistor-value">{found ? `${ohmsText(found.ohms, lang)} ± ${lang === 'de' ? String(found.tolerance).replace('.', ',') : found.tolerance} %` : ''}</p>
    {@render slots(mine, minePlace, (i) => (minePlace = i))}
    {@render palette(mine.length, minePlace, setMine)}
    <p class="muted small">{tr('resistor.whichEnd')}</p>
  </div>
{:else}
  <div class="drill-card" data-state={phase} data-testid="resistor-task" data-bands={task.bands.join(' ')}>
    <div class="drill-prompt">
      <p class="drill-line">{picking ? tr('resistor.pickAsk', { value: ohmsText(task.ohms, lang), tolerance: task.tolerance, n: task.bands.length }) : tr('resistor.readAsk')}</p>
    </div>
    {@render drawing(picking ? picked : task.bands)}
    {#if picking}
      {@render slots(picked, place, (i) => { if (!over) place = i; })}
      {#if !over}{@render palette(picked.length, place, pick)}{/if}
    {:else}
      <p class="resistor-names">{task.bands.map(name).join(', ')}</p>
    {/if}

    <form class="drill-form" onsubmit={check}>
      {#if !picking}
        <label class="drill-answer">
          <span class="sr-only">{tr('drill.answer')}</span>
          <input bind:this={input} bind:value={given} type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label={tr('drill.answer')} placeholder={tr('resistor.placeholder')} readonly={over} oninput={() => (phase = 'asking')} />
        </label>
      {/if}
      {#if over}
        <button type="button" class="btn" bind:this={nextButton} onclick={next}>{tr('drill.next')}</button>
      {:else}
        <button type="submit" class="btn" disabled={picking ? picked.some((b) => b === null) : given.trim() === ''}>{tr('drill.check')}</button>
      {/if}
    </form>

    <div class="drill-feedback" role="status" aria-live="polite">
      {#if phase === 'right'}<p class="drill-right">{tr('drill.right')}</p>
      {:else if phase === 'wrong'}<p class="drill-wrong">{tr(picking ? 'resistor.wrongPick' : 'resistor.wrong')}</p>
      {:else if phase === 'unclear'}<p class="drill-wrong">{tr('resistor.unclear')}</p>{/if}
      {#if over}
        <p>{tr('resistor.solution', { digits: work.digits, factor: work.factor.toLocaleString(lang), value: ohmsText(task.ohms, lang), tolerance: task.tolerance })}</p>
      {/if}
    </div>
    {#if !over}<div class="drill-actions"><button type="button" class="link" onclick={show}>{tr('drill.showSolution')}</button></div>{/if}
  </div>
{/if}

<details class="resistor-table">
  <summary>{tr('resistor.table')}</summary>
  <table>
    <thead><tr><th scope="col">{tr('resistor.color')}</th><th scope="col">{tr('resistor.digitHead')}</th><th scope="col">{tr('resistor.factor')}</th><th scope="col">{tr('resistor.tolerance')}</th></tr></thead>
    <tbody>
      {#each COLORS as c (c)}
        <tr>
          <th scope="row"><span class="resistor-chip" style:background={HEX[c]}></span>{name(c)}</th>
          <td>{digitOf(c) >= 0 ? digitOf(c) : ''}</td>
          <td>{ohmsText(valueLines(['brown', 'black', c, 'gold']).factor, lang)}</td>
          <td>{toleranceOf(c) === undefined ? '' : `${toleranceOf(c)!.toLocaleString(lang)} %`}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</details>
