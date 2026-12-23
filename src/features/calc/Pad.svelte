<script lang="ts" module>
  /** What was worked out, until the app is closed. */
  const kept = $state({ line: '', degrees: true, last: 0, done: false, log: [] as { line: string; value: number }[] });
</script>

<script lang="ts">
  // The pocket calculator. The result stands there while typing; = keeps it for the next sum.
  import { asFraction, calculate, valueText } from '../../core/calc/pad.ts';
  import { app } from '../../core/state.svelte.ts';
  import Tex from '../../ui/Tex.svelte';
  import { t } from '../../i18n/i18n.ts';

  const lang = $derived(app.settings.uiLanguage);
  let field: HTMLInputElement;
  let second = $state(false);
  let asked = $state(false);
  let slashed = $state(false);

  const sum = $derived(calculate(kept.line, { degrees: kept.degrees, last: kept.last, lang }));
  const part = $derived(sum ? asFraction(sum.value) : null);
  const shown = $derived(sum ? (Number.isFinite(sum.value) ? valueText(sum.value, lang) : t('calc.byZero')) : '');

  interface Key {
    say: string;
    /** What it puts in; the cursor goes to the dot when there is one. */
    put?: string;
    act?: () => void;
    name?: string;
    kind?: 'num' | 'op' | 'go' | 'fn';
    pressed?: boolean;
  }
  const comma = $derived(lang === 'de' ? ',' : '.');
  const fn = (say: string, put: string, name?: string): Key => ({ say, put, kind: 'fn', ...(name ? { name } : {}) });
  const num = (say: string): Key => ({ say, put: say, kind: 'num' });
  const op = (say: string, put: string, name: string): Key => ({ say, put, name, kind: 'op' });
  const keys = $derived<Key[]>([
    { say: '2nd', act: () => (second = !second), name: t('calc.key.second'), kind: 'fn', pressed: second },
    second ? fn('sin⁻¹', 'asin(') : fn('sin', 'sin('),
    second ? fn('cos⁻¹', 'acos(') : fn('cos', 'cos('),
    second ? fn('tan⁻¹', 'atan(') : fn('tan', 'tan('),
    fn('%', '%'),
    second ? fn('∛', '^(1/3)', t('calc.key.cube')) : fn('√', '√(', t('calc.key.root')),
    second ? fn('x³', '^3') : fn('x²', '^2'),
    fn('xʸ', '^', t('calc.key.power')),
    second ? fn('10ˣ', '10^') : fn('lg', 'lg('),
    second ? fn('eˣ', 'e^') : fn('ln', 'ln('),
    fn('(', '('),
    fn(')', ')'),
    second ? fn('e', 'e') : fn('π', 'π'),
    fn('·10ˣ', '·10^', t('calc.key.ten')),
    fn('Ans', 'Ans', t('calc.key.last')),
    num('7'), num('8'), num('9'),
    { say: '⌫', act: back, name: t('calc.key.back'), kind: 'op' },
    { say: 'C', act: clear, name: t('calc.key.clear'), kind: 'op' },
    num('4'), num('5'), num('6'), op('·', '·', t('calc.key.times')), op(':', ':', t('calc.key.by')),
    num('1'), num('2'), num('3'), op('+', '+', t('calc.key.plus')), op('−', '−', t('calc.key.minus')),
    num('0'), { say: comma, put: comma, name: t('calc.key.point'), kind: 'num' },
    { say: 'S⇔D', act: () => (slashed = !slashed), name: t('calc.key.fraction'), kind: 'fn', pressed: slashed },
    { say: '=', act: equal, name: t('calc.key.equal'), kind: 'go' }
  ]);

  function put(text: string) {
    asked = false;
    if (kept.done) {
      // After = a sign goes on with the result, a number starts afresh.
      kept.line = /^[+−·:^%]/.test(text) ? 'Ans' : '';
      kept.done = false;
      kept.line += text;
      caret(kept.line.length);
      return;
    }
    const [a, b] = [field.selectionStart ?? kept.line.length, field.selectionEnd ?? kept.line.length];
    kept.line = kept.line.slice(0, a) + text + kept.line.slice(b);
    caret(a + text.length);
  }
  function caret(at: number) {
    queueMicrotask(() => {
      field.setSelectionRange(at, at);
      field.scrollLeft = field.scrollWidth;
    });
  }
  function back() {
    kept.done = false;
    const [a, b] = [field.selectionStart ?? kept.line.length, field.selectionEnd ?? kept.line.length];
    if (a !== b) return (kept.line = kept.line.slice(0, a) + kept.line.slice(b)), caret(a);
    // "sin(" goes in one tap, as it came.
    const gone = /(?:a?(?:sin|cos|tan)\(|l[gn]\(|√\(|Ans|.)$/s.exec(kept.line.slice(0, a))?.[0].length ?? 0;
    kept.line = kept.line.slice(0, a - gone) + kept.line.slice(a);
    caret(a - gone);
  }
  function clear() {
    kept.line = '';
    kept.done = false;
    asked = false;
  }
  function equal() {
    asked = true;
    // Brackets left open at the end are closed, as every calculator does.
    const open = (kept.line.match(/\(/g)?.length ?? 0) - (kept.line.match(/\)/g)?.length ?? 0);
    if (open > 0 && !sum) kept.line += ')'.repeat(open);
    const now = calculate(kept.line, { degrees: kept.degrees, last: kept.last, lang });
    if (!now || !Number.isFinite(now.value)) return;
    if (!kept.done) kept.log = [{ line: kept.line.replace(/Ans/g, valueText(kept.last, lang)), value: now.value }, ...kept.log].slice(0, 12);
    if (/Ans/.test(kept.line)) kept.line = kept.log[0]!.line;
    kept.last = now.value;
    kept.done = true;
    asked = false;
  }
  function typed(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === '=') {
      e.preventDefault();
      equal();
    } else if (e.key === 'Escape') clear();
    else if (kept.done && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      put(({ '*': '·', '/': ':', '-': '−' } as Record<string, string>)[e.key] ?? e.key);
    }
  }
</script>

<section class="cf-pad" aria-label={t('calc.pad')}>
  <div class="cf-pad-screen">
    <div class="cf-pad-angle" role="group" aria-label={t('calc.angle')}>
      <button type="button" aria-pressed={kept.degrees} onclick={() => (kept.degrees = true)}>{t('calc.degrees')}</button>
      <button type="button" aria-pressed={!kept.degrees} onclick={() => (kept.degrees = false)}>{t('calc.radians')}</button>
    </div>
    <!-- No phone keyboard over the keys below; a real one works. -->
    <input bind:this={field} type="text" inputmode="none" autocomplete="off" spellcheck="false" maxlength="200" aria-label={t('calc.line')} placeholder="0" bind:value={kept.line} onkeydown={typed} oninput={() => { kept.done = false; asked = false; }} />
    <output class="cf-pad-result" class:kept={kept.done} aria-live="polite" data-testid="pad-result">
      {#if asked && !sum && kept.line.trim()}<span class="cf-pad-wrong">{t('calc.unfinished')}</span>
      {:else if slashed && part}<Tex tex={`= ${part.n < 0 ? '-' : ''}\\frac{${Math.abs(part.n)}}{${part.d}}`} />
      {:else if shown}= {shown}{:else}&nbsp;{/if}
    </output>
  </div>
  <div class="cf-pad-keys">
    {#each keys as k (k.say + (k.put ?? ''))}
      <button type="button" class={k.kind} aria-label={k.name} title={k.name} aria-pressed={k.pressed} onpointerdown={(e) => e.preventDefault()} onclick={() => (k.act ? k.act() : put(k.put!))}>{k.say}</button>
    {/each}
  </div>
  {#if kept.log.length > 0}
    <div class="cf-pad-log">
      <h2>{t('calc.log')}</h2>
      <ul>
        {#each kept.log as x, i (kept.log.length - i)}
          <li><button type="button" onclick={() => { kept.line = x.line; kept.done = false; field.focus(); }} aria-label={t('calc.again', { sum: x.line })}><span>{x.line}</span><strong>{valueText(x.value, lang)}</strong></button></li>
        {/each}
      </ul>
    </div>
  {/if}
</section>
