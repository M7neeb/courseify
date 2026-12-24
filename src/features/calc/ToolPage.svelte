<script lang="ts" module>
  /** What was typed in each tool, until the app is closed. */
  const kept = new Map<string, Record<string, string>>();
</script>

<script lang="ts">
  // One tool: the task is typed the way it is written, and the whole way stands below at once.
  import { compile } from '../../core/expr.ts';
  import { startValues, toolById, toolsOn } from '../../core/calc/tools.ts';
  import { isWay, type Field } from '../../core/calc/way.ts';
  import { app } from '../../core/state.svelte.ts';
  import GraphView from '../../ui/graph/GraphView.svelte';
  import Tex from '../../ui/Tex.svelte';
  import { loadSubjects } from '../../ui/subjects/list.ts';
  import { t } from '../../i18n/i18n.ts';
  import { wayToNotebook } from './toNotebook.ts';
  import ToolRow from './ToolRow.svelte';

  let { id }: { id: string } = $props();
  const uid = $props.id();
  loadSubjects();
  const lang = $derived(app.settings.uiLanguage);
  // The page is made anew for each tool.
  // svelte-ignore state_referenced_locally
  const tool = toolById(id);
  // svelte-ignore state_referenced_locally
  let typed = $state<Record<string, string>>(kept.get(id) ?? (tool ? startValues(tool, app.settings.uiLanguage) : {}));
  $effect(() => void kept.set(id, $state.snapshot(typed)));

  const answer = $derived(tool?.solve(typed, lang));
  const way = $derived(answer && isWay(answer) ? answer : null);
  const wrong = $derived(answer && !isWay(answer) ? answer : null);
  const graph = $derived(way?.graph ? { ...way.graph, functions: way.graph.functions.map((f) => ({ label: f.label, f: compile(f.expr, ['x']) })) } : null);
  /** A row without formula around its fields names each of them. */
  const plainRow = (row: (string | { tex: string })[]) => row.every((x) => typeof x === 'string' && !x.includes('/'));
  const bare = (f: Field) => f.kind === 'number' && !f.optional && !plainRow(tool!.rows.find((r) => r.some((x) => typeof x === 'string' && x.split('/').includes(f.id))) ?? []);
  const field = (name: string): Field => tool!.fields.find((f) => f.id === name)!;

  // The number keys of an iPhone have no minus and no slash, so those stand next to the fields.
  let at = $state('');
  let last: HTMLInputElement | null = null;
  const keys = $derived(at && tool ? (field(at).keys ?? (field(at).kind === 'number' ? ['±', '/'] : [])) : []);
  function press(key: string) {
    if (!last || !at) return;
    const now = typed[at] ?? '';
    if (key === '±') typed[at] = /^[-−]/.test(now) ? now.slice(1) : `-${now}`;
    else {
      const [a, b] = [last.selectionStart ?? now.length, last.selectionEnd ?? now.length];
      typed[at] = now.slice(0, a) + key + now.slice(b);
      const to = a + key.length;
      queueMicrotask(() => last?.setSelectionRange(to, to));
    }
    last.focus();
  }
  const clear = () => {
    for (const f of tool!.fields) if (f.kind !== 'choice') typed[f.id] = '';
    document.getElementById(`${uid}-${tool!.fields.find((f) => f.kind !== 'choice')!.id}`)?.focus();
  };
</script>

{#snippet input(f: Field)}
  <input id="{uid}-{f.id}" class={f.kind ?? 'number'} type="text" inputmode={f.mode ?? (f.kind === 'number' ? 'decimal' : 'text')} autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="120" size={f.kind === 'number' ? 4 : undefined} placeholder={f.hint} aria-label={bare(f) ? f.label[lang] : undefined} aria-invalid={wrong?.field === f.id} aria-describedby={wrong?.field === f.id ? `${uid}-wrong` : undefined} bind:value={typed[f.id]} onfocus={(e) => { at = f.id; last = e.currentTarget; e.currentTarget.select(); }} />
{/snippet}

<section class="stack cf-calc cf-tool-page">
  <p class="cf-testplan-back"><a href="#/calc">{t('calc.title')}</a></p>
  {#if !tool}
    <h1>{t('calc.gone')}</h1>
  {:else}
    <h1>{tool[lang]}</h1>
    <div class="cf-tool-task">
      {#each tool.rows as row, i (i)}
        <div class="cf-tool-line" class:labelled={!row.some((x) => typeof x !== 'string') || field(typeof row[0] === 'string' ? row[0].split('/')[0]! : tool.fields[0]!.id).kind === 'text'}>
          {#each row as x, k (k)}
            {#if typeof x !== 'string'}<span class="cf-tool-tex"><Tex tex={x.tex} /></span>
            {:else if x.includes('/')}<span class="cf-tool-frac">{#each x.split('/') as n (n)}{@render input(field(n))}{/each}</span>
            {:else}
              {@const f = field(x)}
              {#if f.kind === 'choice'}
                <label class="cf-tool-field"><span class:sr-only={x === 'op'}>{f.label[lang]}</span><select bind:value={typed[f.id]}>{#each f.options! as o (o.id)}<option value={o.id}>{o[lang]}</option>{/each}</select></label>
              {:else if f.kind === 'text' || f.optional || plainRow(row)}
                <label class="cf-tool-field" class:wide={f.kind === 'text'}><span>{f.label[lang]}</span>{@render input(f)}</label>
              {:else}{@render input(f)}{/if}
            {/if}
          {/each}
        </div>
      {/each}
      <div class="cf-tool-do">
        {#each keys as k (k)}<button type="button" class="cf-tool-key" aria-label={k === '±' ? t('calc.key.sign') : undefined} onpointerdown={(e) => e.preventDefault()} onclick={() => press(k)}>{k.trim()}</button>{/each}
        {#if tool.fields.some((f) => f.kind !== 'choice')}<button type="button" class="cf-link" onclick={clear}>{t('formulas.clear')}</button>{/if}
      </div>
      {#if wrong}<p id="{uid}-wrong" class="cf-tool-wrong" role="status">{wrong.why}</p>{/if}
    </div>

    {#if way}
      <div class="cf-tool-cols" class:drawn={graph}>
        <div class="cf-tool-result" aria-live="polite" data-testid="tool-result">
          <h2>{t('formulas.way.result')}</h2>
          {#each way.words ?? [] as w (w)}{@const [name, value] = w.split(/: (.+)/)}<p class="cf-tool-words">{#if value}<span>{name}</span> <strong>{value}</strong>{:else}<strong>{w}</strong>{/if}</p>{/each}
          {#each way.result as r (r)}<div class="cf-math"><Tex tex={r} tall /></div>{/each}
        </div>
        {#if graph}<div class="cf-tool-graph"><GraphView functions={graph.functions} points={graph.points} x={graph.x} y={graph.y} {lang} /></div>{/if}
      </div>
      <h2 class="cf-tool-head">{t('calc.way')}</h2>
      <ol class="cf-tool-way">
        {#each way.steps as s, i (i)}
          <li>
            <p>{s.say}</p>
            {#each s.tex ?? [] as x (x)}<div class="cf-math"><Tex tex={x} tall /></div>{/each}
            {#if s.mono}<pre>{s.mono.join('\n')}</pre>{/if}
            {#if s.table}
              {@const table = s.table}
              <div class="cf-tool-table"><table><thead><tr>{#each table.head as h, c (c)}<th class:mark={c === table.mark}>{h}</th>{/each}</tr></thead><tbody>{#each table.rows as r, n (n)}<tr>{#each r as cell, c (c)}<td class:mark={c === table.mark}>{cell}</td>{/each}</tr>{/each}</tbody></table></div>
            {/if}
          </li>
        {/each}
      </ol>
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-secondary" onclick={() => void wayToNotebook(tool, way, lang)}>{t('calc.toNotebook')}</button></div>
    {/if}

    <section class="cf-calc-tools" aria-labelledby="{uid}-more">
      <h2 id="{uid}-more">{t('formulas.related')}</h2>
      <ul>{#each toolsOn(tool.shelf).filter((x) => x.id !== tool.id) as x (x.id)}<ToolRow href="#/calc/{x.id}" sign={x.sign} name={x[lang]} about={x.about[lang]} />{/each}</ul>
    </section>
  {/if}
</section>
