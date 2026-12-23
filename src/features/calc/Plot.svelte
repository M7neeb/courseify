<script lang="ts" module>
  /** The functions as they were left, until the app is closed. */
  const kept = { exprs: ['a*x^2 + b', 'x + 1', ''] };
</script>

<script lang="ts">
  // Type up to three functions and see them drawn. Letters other than x become sliders.
  import { marksOf, type Mark } from '../../core/calc/look.ts';
  import { valueText } from '../../core/calc/pad.ts';
  import { compile, ExprError, freeLetters } from '../../core/expr.ts';
  import type { GraphParam } from '../../core/graph.ts';
  import { app } from '../../core/state.svelte.ts';
  import GraphView from '../../ui/graph/GraphView.svelte';
  import { t } from '../../i18n/i18n.ts';

  const LABELS = ['f', 'g', 'h'];
  let exprs = $state(kept.exprs);
  $effect(() => void (kept.exprs = $state.snapshot(exprs)));
  let xMin = $state(-10);
  let xMax = $state(10);
  let yMin = $state(-8);
  let yMax = $state(8);

  /** Letters other than x used in the functions become sliders from -5 to 5. */
  const paramNames = $derived([...new Set(exprs.flatMap((e) => freeLetters(e)))].sort());
  const params = $derived<GraphParam[]>(paramNames.map((name) => ({ name, min: -5, max: 5, step: 0.1, value: 1 })));

  const parsed = $derived(
    exprs.map((e, i) => {
      if (!e.trim()) return { error: '', fn: null };
      try {
        return { error: '', fn: { label: LABELS[i], f: compile(e, ['x', ...paramNames]) } };
      } catch (err) {
        return { error: err instanceof ExprError ? err.message : 'error', fn: null };
      }
    })
  );
  const functions = $derived(parsed.flatMap((p) => (p.fn ? [p.fn] : [])));
  const xRange = $derived<[number, number]>(xMin < xMax ? [xMin, xMax] : [-10, 10]);
  const yRange = $derived<[number, number]>(yMin < yMax ? [yMin, yMax] : [-8, 8]);

  let seen = $state<{ x: [number, number]; scope: Record<string, number> }>({ x: [-10, 10], scope: {} });
  const marks = $derived(marksOf(functions.map((fn) => (x: number) => fn.f({ ...seen.scope, x })), seen.x[0], seen.x[1]));
  const lang = $derived(app.settings.uiLanguage);
  const short = (v: number) => valueText(Math.round(v * 1000) / 1000, lang);
  const KINDS = ['zero', 'max', 'min', 'meet', 'start'] as const;
  const label = (m: Mark) => (m.kind === 'meet' ? `${functions[m.of]!.label}, ${functions[m.with]!.label}` : functions[m.of]!.label);
  /** The ones that are drawn as well; more would cover the curve. */
  const drawn = $derived(marks.filter((m) => m.kind !== 'start').length <= 9 ? marks.filter((m) => m.kind !== 'start').map((m): [number, number] => [m.x, m.y]) : []);
</script>

<div class="graph-plotter stack">
  {#if functions.length}
    <GraphView {functions} {params} x={xRange} y={yRange} lang={app.settings.uiLanguage} points={drawn} onlook={(x, scope) => (seen = { x, scope })} />
  {/if}
  {#each exprs as _, i (i)}
    <label class="graph-fn-field">
      <span class={`graph-swatch c${i}`}></span>
      <span class="graph-fn-name">{LABELS[i]}(x) =</span>
      <input type="text" bind:value={exprs[i]} spellcheck="false" autocomplete="off" autocapitalize="off" placeholder={t('graph.fnPlaceholder')} aria-invalid={parsed[i].error ? 'true' : undefined} />
    </label>
    {#if parsed[i].error}<p class="graph-fn-error small">{t('graph.cannotRead', { why: parsed[i].error })}</p>{/if}
  {/each}
  {#if marks.length > 0}
    <dl class="cf-plot-marks" data-testid="plot-marks">
      {#each KINDS as kind (kind)}
        {@const list = marks.filter((m) => m.kind === kind)}
        {#if list.length > 0}<div><dt>{t(`calc.mark.${kind}`)}</dt><dd>{#each list as m, i (i)}<span>{#if functions.length > 1}<em>{label(m)}</em> {/if}({short(m.x)} | {short(m.y)})</span>{/each}</dd></div>{/if}
      {/each}
    </dl>
  {/if}
  <details class="graph-range">
    <summary>{t('graph.range')}</summary>
    <div class="graph-range-fields">
      <label>x {t('graph.from')} <input type="number" bind:value={xMin} /></label>
      <label>{t('graph.to')} <input type="number" bind:value={xMax} /></label>
      <label>y {t('graph.from')} <input type="number" bind:value={yMin} /></label>
      <label>{t('graph.to')} <input type="number" bind:value={yMax} /></label>
    </div>
  </details>
  <p class="muted small">{t('graph.syntax')}</p>
</div>
