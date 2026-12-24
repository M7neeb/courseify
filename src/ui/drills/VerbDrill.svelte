<script lang="ts">
  // Irregular verbs: the base form is given, the other two are typed. A miss comes back a few verbs later.
  import { tick, untrack } from 'svelte';
  import type { Level } from '../../core/drills.ts';
  import { afterSpelling, nextSpelling, type Round } from '../../core/spelling.ts';
  import { recordActivity } from '../../core/state.svelte.ts';
  import { checkVerb, verbsOf } from '../../core/verbs.ts';
  import { playCorrect, playWrong } from '../sound.ts';
  import { t } from '../../i18n/i18n.ts';

  let { level, sounds = false, onResult }: { level: Level; sounds?: boolean; onResult?: (r: { firstTry: boolean; solved: boolean }) => void } = $props();

  let round: Round = { asked: [], missed: {} };
  const verbs = $derived(verbsOf(level));
  let verb = $state.raw(untrack(() => nextSpelling(verbsOf(level), round)));
  let typed = $state({ past: '', participle: '' });
  let result = $state<{ past: boolean; participle: boolean } | null>(null);
  const right = $derived(result !== null && result.past && result.participle);
  let first = $state<HTMLInputElement>();
  let second = $state<HTMLInputElement>();
  let onward = $state<HTMLButtonElement>();
  const FORMS = ['past', 'participle'] as const;

  async function next() {
    verb = nextSpelling(verbs, round);
    typed = { past: '', participle: '' };
    result = null;
    await tick();
    first?.focus();
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (result) return void next();
    // Enter in the first field goes on to the second.
    if (typed.past.trim() && !typed.participle.trim() && document.activeElement === first) return second?.focus();
    result = checkVerb(verb, typed.past, typed.participle);
    const ok = result.past && result.participle;
    round = afterSpelling(round, verb.id, ok);
    if (sounds) (ok ? playCorrect : playWrong)();
    if (ok) void recordActivity('correct');
    onResult?.({ firstTry: ok, solved: ok });
    await tick();
    onward?.focus();
  }

  let started = untrack(() => level);
  $effect(() => {
    if (started === level) return;
    started = level;
    untrack(() => {
      round = { asked: [], missed: {} };
      void next();
    });
  });
</script>

<form class="drill-card cf-verbs" data-state={result === null ? 'asking' : right ? 'right' : 'wrong'} onsubmit={submit}>
  <p class="cf-verbs-base"><strong lang="en" data-testid="verb">{verb.base}</strong> <span class="muted" lang="de">{verb.de}</span></p>
  <div class="cf-verbs-forms">
    {#each FORMS as form (form)}
      <label>
        <span>{t(`verbs.${form}`)}</span>
        {#if form === 'past'}<input type="text" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next" readonly={result !== null} aria-invalid={result !== null && !result.past} bind:this={first} bind:value={typed.past} />
        {:else}<input type="text" lang="en" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" readonly={result !== null} aria-invalid={result !== null && !result.participle} bind:this={second} bind:value={typed.participle} />{/if}
        {#if result}<strong class="drill-right" lang="en">{verb[form].join(' / ')}</strong>{/if}
      </label>
    {/each}
  </div>
  <div class="drill-feedback" role="status">{#if result}<p class={right ? 'drill-right' : 'drill-wrong'}>{t(right ? 'drill.right' : 'verbs.wrong')}</p>{/if}</div>
  <div class="drill-form"><button type="submit" class="btn primary" bind:this={onward}>{t(result ? 'drill.next' : 'drill.check')}</button></div>
</form>
