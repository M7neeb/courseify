<script lang="ts">
  // German spelling, one sentence at a time. What was wrong is asked again a few sentences later.
  import { untrack } from 'svelte';
  import { commaMistakes, commaWords, withCommas } from '../../core/commas.ts';
  import type { Level } from '../../core/drills.ts';
  import { afterSpelling, capitalize, nextSpelling, spellingTasks, withoutCapitals, type Round, type SpellingDrill } from '../../core/spelling.ts';
  import { recordActivity } from '../../core/state.svelte.ts';
  import type { Question } from '../../core/types.ts';
  import { playCorrect, playWrong } from '../sound.ts';
  import CapitalSentence from '../language/CapitalSentence.svelte';
  import CommaSentence from '../language/CommaSentence.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { drill, level, sounds = false, onResult }: { drill: SpellingDrill; level: Level; sounds?: boolean; onResult?: (r: { firstTry: boolean; solved: boolean }) => void } = $props();

  let round: Round = { asked: [], missed: {} };
  const tasks = $derived(spellingTasks(drill, level));
  let task = $state.raw(untrack(() => nextSpelling(spellingTasks(drill, level), round)));
  let set = $state<number[]>([]);
  let chosen = $state('');
  let phase = $state<'asking' | 'right' | 'wrong'>('asking');
  /** The words of a pair in the order of the alphabet, so the place gives nothing away. */
  const words = $derived([...(task.words ?? [])].sort((a, b) => a.localeCompare(b, 'de')));
  const question = $derived<Question>({ id: task.id, kind: 'comma', prompt: t(`drill.${drill}.name`), answer: task.also ? [task.text, task.also] : task.text });

  /** What was set, to compare with the right sentence. */
  const given = $derived.by(() => {
    if (drill === 'commas') return withCommas(commaWords(question), set);
    if (drill === 'capitals') return withoutCapitals(task.text).words.map((w, i) => (set.includes(i) ? capitalize(w) : w)).join(' ');
    return '';
  });

  function next() {
    task = nextSpelling(tasks, round);
    set = [];
    chosen = '';
    phase = 'asking';
  }

  function settle(right: boolean) {
    if (phase !== 'asking') return;
    round = afterSpelling(round, task.id, right);
    phase = right ? 'right' : 'wrong';
    if (sounds) (right ? playCorrect : playWrong)();
    if (right) void recordActivity('correct');
    onResult?.({ firstTry: right, solved: right });
  }

  function check() {
    if (drill === 'commas') {
      const { missing, extra } = commaMistakes(question, set);
      settle(missing.length + extra.length === 0);
    } else {
      const { capital } = withoutCapitals(task.text);
      settle(capital.length === set.length && capital.every((i) => set.includes(i)));
    }
  }

  function choose(word: string) {
    chosen = word;
    settle(word === task.words?.[0]);
  }

  // Another level or drill starts afresh.
  let started = untrack(() => `${drill}${level}`);
  $effect(() => {
    if (started === `${drill}${level}`) return;
    started = `${drill}${level}`;
    untrack(() => {
      round = { asked: [], missed: {} };
      next();
    });
  });
</script>

<div class="drill-card cf-spelling" data-state={phase} lang="de">
  {#if drill === 'commas'}
    <CommaSentence {question} {set} how={false} reveal={phase !== 'asking'} onchange={(x) => (set = x)} />
  {:else if drill === 'capitals'}
    <CapitalSentence text={task.text} {set} reveal={phase !== 'asking'} label={t('drill.capitals.name')} onchange={(x) => (set = x)} />
  {:else}
    {@const [before, after] = task.text.split('___')}
    <p class="cf-spelling-gap" data-testid="gap">{before}{#if phase === 'asking'}<span class="cf-spelling-hole" aria-label={t('german.gap')}></span>{:else}<strong>{task.words?.[0]}</strong>{/if}{after}</p>
    <div class="cf-spelling-words" role="group" aria-label={t('german.choose')}>
      {#each words as w (w)}<button type="button" class="option" class:right={phase !== 'asking' && w === task.words?.[0]} class:wrong={phase === 'wrong' && w === chosen} disabled={phase !== 'asking'} onclick={() => choose(w)}>{w}</button>{/each}
    </div>
  {/if}
  <div class="drill-feedback" role="status">
    {#if phase !== 'asking'}
      <p class={phase === 'right' ? 'drill-right' : 'drill-wrong'}>{t(phase === 'right' ? 'drill.right' : 'german.wrong')}</p>
      <p>{task.why}</p>
      {#if phase === 'wrong' && given}<p class="muted">{t('quiz.yourAnswer')}: {given}</p>{/if}
    {/if}
  </div>
  <div class="drill-form">
    {#if phase !== 'asking'}<button type="button" class="btn primary" onclick={next}>{t('drill.next')}</button>
    {:else if drill !== 'wordpairs'}<button type="button" class="btn primary" onclick={check}>{t('drill.check')}</button>{/if}
  </div>
</div>
