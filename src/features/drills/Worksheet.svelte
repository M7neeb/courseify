<script lang="ts">
  // A worksheet: problems from the drills on paper, with room to work and the solutions on a page of their
  // own. What is on it stands in the address, so the link brings back the same sheet.
  import { untrack } from 'svelte';
  import { localDecimals, type Level } from '../../core/drills.ts';
  import { makeSheet, newSeed, readSheet, roomFor, SHEET_COUNTS, SHEET_SHELVES, sheetDrills, sheetId, type SheetItem, type SheetSpec } from '../../core/worksheet.ts';
  import { app, showToast } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { lineHtml } from '../../ui/drills/lines.ts';
  import { shareText } from '../../ui/shareText.ts';

  let { id }: { id: string } = $props();
  const start = untrack(() => readSheet(id, newSeed()));
  let spec = $state<SheetSpec>(start.spec);
  let room = $state(true);
  let print = $state(true);
  let steps = $state(true);
  let peek = $state(false);
  /** Open from the start only where the address already names some of the kinds. */
  let choosing = $state(start.spec.drills.length < sheetDrills(start.spec.shelf).length);

  const lang = $derived(app.settings.uiLanguage);
  const items = $derived(makeSheet($state.snapshot(spec) as SheetSpec));
  const kinds = $derived(sheetDrills(spec.shelf));
  /** Sentences and verbs need the whole width, sums fit side by side. */
  const wide = $derived(spec.shelf === 'languages' || spec.shelf === 'nets');
  const address = $derived(`#/drills/${sheetId(spec)}`);
  $effect(() => {
    if (location.hash !== address) history.replaceState(history.state, '', address);
  });

  function change(patch: Partial<SheetSpec>) {
    spec = { ...spec, ...patch };
    peek = false;
  }
  function toggle(drill: string) {
    const next = spec.drills.includes(drill) ? spec.drills.filter((x) => x !== drill) : kinds.filter((x) => x === drill || spec.drills.includes(x));
    if (next.length > 0) change({ drills: next });
  }
  async function share() {
    const result = await shareText(`${t('worksheet.title')}: ${t(`drills.shelf.${spec.shelf}`)}\n${location.origin}${location.pathname}${address}`);
    if (result === 'copied' || result === 'failed') showToast(t(result === 'copied' ? 'worksheet.copied' : 'mynotes.copyFailed'));
  }
  const choices = (item: SheetItem) => (item.kind === 'sentence' && item.task.words ? [...item.task.words].sort((a, b) => a.localeCompare(b, 'de')).join(' / ') : '');
</script>

{#snippet asked(item: SheetItem)}
  {#if item.kind === 'problem'}
    {#each item.problem.prompt as line, i (i)}{#if 'mono' in line}<p class="drill-mono">{line.mono}</p>{:else}<div class="drill-line">{@html lineHtml(line, lang)}</div>{/if}{/each}
    {#if room}<div class="cf-squares" style="--rows: {roomFor(item)}" aria-hidden="true"></div>{/if}
    <p class="cf-answer-line"><span>{t('worksheet.answer')}:</span><i></i>{#if item.problem.unit}<span>{item.problem.unit}</span>{/if}</p>
  {:else if item.kind === 'verb'}
    <p class="cf-worksheet-do">{t('worksheet.do.verbs')}</p>
    <p class="cf-answer-line"><span lang="en"><strong>{item.verb.base}</strong></span><span class="cf-worksheet-dim" lang="de">{item.verb.de}</span><i></i><i></i></p>
  {:else}
    <p class="cf-worksheet-do">{t(`worksheet.do.${item.drill}`)}{#if choices(item)}: <span lang="de">{choices(item)}</span>{/if}</p>
    <p lang="de" class="cf-worksheet-text">{#each item.shown.split('___') as part, i (i)}{#if i > 0}<i class="cf-worksheet-gap"></i>{/if}{part}{/each}</p>
    {#if item.drill === 'capitals'}<p class="cf-answer-line"><i></i></p>{/if}
  {/if}
{/snippet}

{#snippet solved(item: SheetItem)}
  {#if item.kind === 'problem'}
    <p><strong>{localDecimals(item.problem.answer, lang)}{item.problem.unit ? ` ${item.problem.unit}` : ''}</strong></p>
    {#if steps}{#each item.problem.steps as line, i (i)}{#if 'mono' in line}<p class="drill-mono">{line.mono}</p>{:else}<div class="drill-line">{@html lineHtml(line, lang)}</div>{/if}{/each}{/if}
  {:else if item.kind === 'verb'}
    <p lang="en">{item.verb.base}, <strong>{item.verb.past.join(' / ')}, {item.verb.participle.join(' / ')}</strong></p>
  {:else}
    <p lang="de"><strong>{item.right}</strong></p>
    {#if steps}<p lang="de">{item.task.why}</p>{/if}
    {#if item.task.also}<p lang="de">{t('worksheet.also')} {item.task.also}</p>{/if}
  {/if}
{/snippet}

<section class="cf-worksheet stack" class:no-solutions={!print}>
  <div class="cf-worksheet-set stack">
    <a class="link small" href="#/drills">{t('drills.back')}</a>
    <h1>{t('worksheet.title')}</h1>
    <p class="muted">{t('worksheet.intro')}</p>

    <div class="cf-worksheet-options">
      <label class="cf-field"><span>{t('worksheet.topic')}</span>
        <select value={spec.shelf} onchange={(e) => { const shelf = e.currentTarget.value as SheetSpec['shelf']; change({ shelf, drills: sheetDrills(shelf) }); }}>
          {#each SHEET_SHELVES as s (s)}<option value={s}>{t(`drills.shelf.${s}`)}</option>{/each}
        </select>
      </label>
      <div><span class="cf-worksheet-label" id="sheet-level">{t('drills.level')}</span>
        <div class="cf-segmented" role="group" aria-labelledby="sheet-level">{#each [1, 2, 3] as Level[] as l (l)}<button type="button" aria-pressed={spec.level === l} onclick={() => change({ level: l })}>{t(`drills.level${l}`)}</button>{/each}</div>
      </div>
      <div><span class="cf-worksheet-label" id="sheet-count">{t('worksheet.count')}</span>
        <div class="cf-segmented" role="group" aria-labelledby="sheet-count">{#each SHEET_COUNTS as n (n)}<button type="button" aria-pressed={spec.count === n} onclick={() => change({ count: n })}>{n}</button>{/each}</div>
      </div>
    </div>
    <div class="cf-worksheet-checks" role="group" aria-label={t('worksheet.paper')}>
      {#if spec.shelf !== 'languages'}<label class="check"><input type="checkbox" bind:checked={room} />{t('worksheet.room')}</label>{/if}
      <label class="check"><input type="checkbox" bind:checked={print} />{t('worksheet.withSolutions')}</label>
      <label class="check"><input type="checkbox" bind:checked={steps} />{t(spec.shelf === 'languages' ? 'worksheet.withRules' : 'worksheet.withSteps')}</label>
    </div>
    {#if kinds.length > 1}
      <details class="cf-worksheet-kinds" bind:open={choosing}>
        <summary>{t('worksheet.kinds')} <span class="muted">{spec.drills.length === kinds.length ? t('worksheet.everything') : t('worksheet.some', { n: spec.drills.length, all: kinds.length })}</span></summary>
        <div class="cf-worksheet-checks" role="group" aria-label={t('worksheet.kinds')}>
          {#each kinds as k (k)}<label class="check"><input type="checkbox" checked={spec.drills.includes(k)} disabled={spec.drills.length === 1 && spec.drills[0] === k} onchange={() => toggle(k)} />{t(`drill.${k}.name`)}</label>{/each}
        </div>
      </details>
    {/if}
    <div class="cf-actions">
      <button type="button" class="cf-btn cf-btn-primary" onclick={() => window.print()}>{t('sheet.print')}</button>
      <button type="button" class="cf-btn cf-btn-secondary" onclick={() => change({ seed: newSeed() })}>{t('worksheet.again')}</button>
      <button type="button" class="cf-btn cf-btn-ghost" onclick={share}>{t('worksheet.share')}</button>
    </div>
    <p class="muted small">{t('worksheet.sameLink')}</p>
  </div>

  <article class="cf-worksheet-page" class:wide aria-labelledby="sheet-title">
    <header>
      <h2 id="sheet-title">{t(`drills.shelf.${spec.shelf}`)}</h2>
      <p>{t(`drills.level${spec.level}`)}, {t('worksheet.number', { code: spec.seed })}</p>
      <p class="cf-answer-line"><span>{t('worksheet.name')}:</span><i></i><span>{t('worksheet.date')}:</span><i class="short"></i></p>
    </header>
    <ol data-testid="sheet-items">{#each items as item, i (i)}<li>{@render asked(item)}</li>{/each}</ol>
  </article>

  <div class="cf-worksheet-set"><button type="button" class="cf-btn cf-btn-secondary" aria-expanded={peek} aria-controls="sheet-solutions" onclick={() => (peek = !peek)}>{t(peek ? 'worksheet.hide' : 'worksheet.look')}</button></div>
  <article class="cf-worksheet-page solutions" class:wide class:peek id="sheet-solutions" aria-labelledby="sheet-solutions-title">
    <header>
      <h2 id="sheet-solutions-title">{t('worksheet.solutions')}</h2>
      <p>{t(`drills.shelf.${spec.shelf}`)}, {t(`drills.level${spec.level}`)}, {t('worksheet.number', { code: spec.seed })}</p>
    </header>
    <ol data-testid="sheet-solutions">{#each items as item, i (i)}<li>{@render solved(item)}</li>{/each}</ol>
  </article>
</section>
