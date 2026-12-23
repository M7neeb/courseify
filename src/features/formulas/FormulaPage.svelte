<script lang="ts" module>
  /** What was typed for each formula, until the app is closed. */
  const kept = new Map<string, { wanted: string; typed: Record<string, { text: string; unit: string }> }>();
</script>

<script lang="ts">
  // One formula: pick what is asked for, type the rest, and read the result with the way to it.
  import { formulaTex, mainOf, numberTex, readTyped, solve, unitTex, workingTex, type Typed } from '../../core/formulas/formula.ts';
  import { relatedTo } from '../../core/formulas/find.ts';
  import { FORMULAS } from '../../core/formulas/list.ts';
  import { fittingUnit, showNumber, unitIn, unitsOf } from '../../core/formulas/units.ts';
  import { app } from '../../core/state.svelte.ts';
  import NavIcon from '../../ui/NavIcon.svelte';
  import Tex from '../../ui/Tex.svelte';
  import { t } from '../../i18n/i18n.ts';
  import { formulasToCards } from './cards.ts';
  import FormulaRow from './FormulaRow.svelte';
  import { isStarred, toggleStar } from './stars.ts';

  let { id }: { id: string } = $props();
  const uid = $props.id();
  const lang = $derived(app.settings.uiLanguage);
  // The page is made anew for each formula.
  // svelte-ignore state_referenced_locally
  const formula = FORMULAS.find((f) => f.id === id);
  const names = Object.keys(formula?.vars ?? {});
  const askable = Object.keys(formula?.is ?? {});

  // svelte-ignore state_referenced_locally
  const before = kept.get(id);
  let wanted = $state(before?.wanted ?? (formula ? mainOf(formula) : ''));
  let typed = $state<Record<string, { text: string; unit: string }>>(
    before?.typed ?? Object.fromEntries(names.map((n) => [n, { text: formula!.vars[n]!.start === undefined ? '' : String(formula!.vars[n]!.start).replace('.', app.settings.uiLanguage === 'de' ? ',' : '.'), unit: unitsOf(formula!.vars[n]!.unit)[0]!.id }]))
  );
  $effect(() => void kept.set(id, { wanted, typed: $state.snapshot(typed) }));

  const inputs = $derived(names.filter((n) => n !== wanted));
  const read = $derived(Object.fromEntries(inputs.map((n) => [n, readTyped(typed[n]!.text)])));
  const missing = $derived(inputs.filter((n) => typed[n]!.text.trim() === ''));
  const wrong = $derived(inputs.filter((n) => typed[n]!.text.trim() !== '' && read[n] === null));
  const values = $derived<Record<string, Typed> | null>(missing.length + wrong.length > 0 ? null : Object.fromEntries(inputs.map((n) => [n, { value: read[n]!, unit: typed[n]!.unit }])));
  const results = $derived(!values || !formula ? [] : solve(formula, wanted, Object.fromEntries(Object.entries(values).map(([n, x]) => [n, x.value * unitIn(formula.vars[n]!.unit, x.unit).f]))));
  const working = $derived(values && formula && results.length > 0 ? workingTex(formula, wanted, values, lang) : null);
  const goal = $derived(formula?.vars[wanted]);

  const sameUnit = (value: number) => fittingUnit(goal!.unit, value).id === unitsOf(goal!.unit)[0]!.id;
  /** The number keys of an iPhone have no minus. */
  const signs = formula?.shelf === 'maths' || formula?.id === 'kelvin' || formula?.id === 'heat' || formula?.id === 'warm';
  function resultTex(value: number, i: number): string {
    const unit = fittingUnit(goal!.unit, value);
    return `${goal!.tex}${results.length > 1 ? `_{${i + 1}}` : ''} = ${numberTex(showNumber(value / unit.f, lang, goal!.unit === '€'))}${unitTex(unit.id)}`;
  }

  /** What was asked for becomes a value like the others, so the way back can be checked. */
  function ask(name: string) {
    if (!goal || name === wanted) return;
    const first = results[0];
    if (first !== undefined) {
      const unit = fittingUnit(goal.unit, first);
      const text = String(Number((first / unit.f).toPrecision(6)));
      typed[wanted] = { text: lang === 'de' ? text.replace('.', ',') : text, unit: unit.id };
    }
    wanted = name;
  }
  function clear() {
    for (const n of names) typed[n]!.text = '';
  }
</script>

<section class="stack cf-formulas cf-formula-page">
  <p class="cf-testplan-back"><a href="#/formulas">{t('formulas.back')}</a></p>
  {#if !formula || !goal}
    <h1>{t('formulas.gone')}</h1>
  {:else}
    <div class="cf-formula-title">
      <h1>{formula[lang]}</h1>
      <button type="button" class="cf-row-btn" aria-pressed={isStarred(id)} aria-label={t('formulas.star', { name: formula[lang] })} title={t('formulas.starShort')} onclick={() => toggleStar(id)}><NavIcon name={isStarred(id) ? 'star-on' : 'star'} size={24} /></button>
    </div>
    <div class="cf-formula-plate"><Tex tex={formulaTex(formula, wanted, lang)} display /></div>
    {#if formula.note}<p class="cf-formula-note">{formula.note[lang]}</p>{/if}

    <div class="cf-formula-cols">
      <div>
        <h2 id="{uid}-ask">{t('formulas.ask')}</h2>
        <div class="cf-formula-ask" role="group" aria-labelledby="{uid}-ask">
          {#each askable as n (n)}<button type="button" aria-pressed={wanted === n} aria-label={formula.vars[n]![lang]} title={formula.vars[n]![lang]} onclick={() => ask(n)}><Tex tex={formula.vars[n]!.tex} /></button>{/each}
        </div>
        <h2>{t('formulas.given')}</h2>
        <div class="cf-formula-in">
          {#each inputs as n (n)}
            {@const v = formula.vars[n]!}
            <div class="cf-formula-field" class:wrong={wrong.includes(n)}>
              <label for="{uid}-{n}"><Tex tex={v.tex} /><span>{v[lang]}</span></label>
              <div>
                <input id="{uid}-{n}" type="text" inputmode={signs ? 'text' : 'decimal'} autocomplete="off" maxlength="30" aria-invalid={wrong.includes(n)} aria-describedby={wrong.includes(n) ? `${uid}-${n}-wrong` : undefined} bind:value={typed[n]!.text} />
                {#if unitsOf(v.unit).length > 1}<select aria-label={t('formulas.unit', { name: v[lang] })} bind:value={typed[n]!.unit}>{#each unitsOf(v.unit) as u (u.id)}<option value={u.id}>{u.id}</option>{/each}</select>
                {:else if unitsOf(v.unit)[0]!.id}<span class="cf-formula-unit">{unitsOf(v.unit)[0]!.id}</span>{/if}
              </div>
              {#if wrong.includes(n)}<p id="{uid}-{n}-wrong" class="cf-formula-wrong">{t('formulas.notNumber')}</p>{/if}
            </div>
          {/each}
        </div>
        <button type="button" class="cf-link cf-formula-all" onclick={clear}>{t('formulas.clear')}</button>
      </div>

      <div class="cf-formula-out" aria-live="polite">
        <h2>{goal[lang]}</h2>
        {#if values && results.length === 0}
          <p>{t('formulas.noResult')}</p>
        {:else if working}
          {#each results as r, i (i)}<div class="cf-formula-result" data-testid="formula-result"><Tex tex={resultTex(r, i)} display /></div>{/each}
          <ol class="cf-formula-way">
            <li><span>{t('formulas.way.given')}</span>{#each working.given as g (g)}<div class="cf-math"><Tex tex={g} /></div>{/each}</li>
            <li><span>{t(wanted === mainOf(formula) ? 'formulas.way.formula' : 'formulas.way.turned')}</span>{#if wanted !== mainOf(formula)}<div class="cf-math"><Tex tex={formulaTex(formula, mainOf(formula), lang)} tall /></div>{/if}<div class="cf-math"><Tex tex={working.formula} tall /></div></li>
            <li><span>{t('formulas.way.put')}</span>{#each working.put as p (p)}<div class="cf-math"><Tex tex={p} tall /></div>{/each}</li>
            <li><span>{t('formulas.way.result')}</span>{#each working.result as r, i (r)}<div class="cf-math"><Tex tex={`${r}${sameUnit(results[i]!) ? '' : ` = ${resultTex(results[i]!, i).split(' = ')[1]}`}`} /></div>{/each}</li>
          </ol>
        {:else}
          <p class="cf-muted">{t('formulas.missing')}</p>
        {/if}
      </div>
    </div>

    <div class="cf-actions">
      {#if formula.drill}<a class="cf-btn cf-btn-secondary" href="#/drills/{formula.drill}">{t('formulas.drill')}</a>{/if}
      <button type="button" class="cf-btn cf-btn-ghost" onclick={() => void formulasToCards([formula], t('formulas.deck', { shelf: t(`formulas.shelf.${formula.shelf}`) }))}>{t('formulas.toCard')}</button>
    </div>
    {#if relatedTo(formula).length > 0}
      <section aria-labelledby="{uid}-more"><h2 id="{uid}-more" class="cf-formula-head">{t('formulas.related')}</h2><ul class="cf-formula-list">{#each relatedTo(formula) as f (f.id)}<FormulaRow formula={f} />{/each}</ul></section>
    {/if}
  {/if}
</section>
