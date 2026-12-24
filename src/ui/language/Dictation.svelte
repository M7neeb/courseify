<script lang="ts">
  // One dictated sentence after the other: listen as often as needed, write, compare word by word.
  // What was wrong is dictated again a few sentences later.
  import { onDestroy, tick, untrack } from 'svelte';
  import { compareHeard, type Dictated, type Heard } from '../../core/dictation.ts';
  import { letters } from '../../core/deckLearn.ts';
  import { afterSpelling, nextSpelling, type Round } from '../../core/spelling.ts';
  import { app, recordActivity } from '../../core/state.svelte.ts';
  import NavIcon from '../NavIcon.svelte';
  import { playCorrect, playWrong } from '../sound.ts';
  import { canSpeak, hush, NORMAL_RATE, SLOW_RATE, speak, voice } from '../voice.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { items, lang, voiceName, once = false, onResult, ondone }: {
    items: readonly Dictated[];
    /** What is written, for the comparison. */
    lang: string;
    /** What it is spoken in, for example "en-GB". */
    voiceName: string;
    /** Through the list until each was right once, instead of on and on. */
    once?: boolean;
    onResult?: (r: { firstTry: boolean; solved: boolean }) => void;
    ondone?: (missed: Dictated[]) => void;
  } = $props();

  const uid = $props.id();
  let round = $state.raw<Round>({ asked: [], missed: {} });
  let solved = $state.raw(new Set<string>());
  let slips = $state.raw(new Set<string>());
  let item = $state.raw(untrack(() => nextSpelling(items, round)));
  let typed = $state('');
  let heard = $state.raw<Heard | null>(null);
  let played = $state(false);
  let field = $state<HTMLTextAreaElement>();
  let onward = $state<HTMLButtonElement>();
  onDestroy(() => hush(uid));

  /** Has to start inside a tap, or a phone stays silent. */
  function say(rate = NORMAL_RATE) {
    if (voice.id === uid) return hush(uid);
    speak(uid, voiceName, [{ text: item.text, rate }]);
    played = true;
    if (!heard) field?.focus({ preventScroll: true });
  }

  async function check(event?: Event) {
    event?.preventDefault();
    if (heard) return;
    hush(uid);
    heard = compareHeard(typed, item.text, lang);
    round = afterSpelling(round, item.id, heard.right);
    if (heard.right) {
      solved = new Set([...solved, item.id]);
      void recordActivity('correct');
    } else slips = new Set([...slips, item.id]);
    if (app.settings.sounds) (heard.right ? playCorrect : playWrong)();
    onResult?.({ firstTry: heard.right, solved: heard.right });
    await tick();
    onward?.focus({ preventScroll: true });
  }

  /** So little is right that a comparison word by word says nothing. */
  const far = $derived(heard !== null && heard.words.filter((w) => w.ok).length < heard.words.length / 2);

  function next() {
    const left = once ? items.filter((x) => !solved.has(x.id)) : items;
    if (left.length === 0) return ondone?.(items.filter((x) => slips.has(x.id)));
    item = nextSpelling(left, round);
    typed = '';
    heard = null;
    say();
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey) void check(event);
  }
</script>

{#if !canSpeak()}
  <p role="alert">{t('dictation.noVoice')}</p>
{:else}
  <form class="drill-card cf-dictation" data-state={heard === null ? 'asking' : heard.right ? 'right' : 'wrong'} onsubmit={check}>
    {#if once}<p class="cf-muted cf-small">{t('deck.sticks', { done: solved.size, total: items.length })}</p>{/if}
    <div class="cf-dictation-say">
      <button type="button" class="cf-btn {played ? 'cf-btn-secondary' : 'cf-btn-primary'}" onclick={() => say()}><NavIcon name="volume" size={22} />{t(voice.id === uid ? 'dictation.stop' : played ? 'dictation.again' : 'dictation.play')}</button>
      <button type="button" class="cf-btn cf-btn-ghost" onclick={() => say(SLOW_RATE)}>{t('dictation.slow')}</button>
    </div>
    {#if heard === null}
      <label class="cf-field"><span>{t('dictation.write')}</span><textarea rows="2" {lang} autocomplete="off" autocapitalize="off" {...{ autocorrect: 'off' }} spellcheck="false" enterkeyhint="done" bind:this={field} bind:value={typed} onkeydown={onKey}></textarea></label>
      <div class="drill-form"><button type="submit" class="btn primary" disabled={!played}>{t(typed.trim() ? 'drill.check' : 'deck.dontKnow')}</button></div>
    {:else}
      <div role="status">
        <p class={heard.right ? 'drill-right' : 'drill-wrong'}>{t(heard.right ? 'drill.right' : 'dictation.wrong')}</p>
        {#if far}<p class="cf-dictation-text" {lang}><strong>{#if heard.words.length < 3 && typed.trim()}{#each letters(typed, item.text) as l, i (i)}{#if l.ok}{l.text}{:else}<mark>{l.text}</mark>{/if}{/each}{:else}{item.text}{/if}</strong></p>{#if typed.trim()}<p class="cf-muted" {lang}>{t('quiz.yourAnswer')}: {typed.trim()}</p>{/if}
        {:else}<p class="cf-dictation-text" {lang}>{#each heard.words as w, i (i)}{#if w.ok}<span>{w.text}</span>{:else}<span class="off"><mark>{w.text}</mark><small>{w.typed || t('dictation.missing')}</small></span>{/if}{' '}{/each}</p>{/if}
        {#if !far && heard.extra.length > 0}<p>{t('dictation.extra', { words: heard.extra.join(', ') })}</p>{/if}
        {#if heard.commas > 0}<p>{t(heard.commas === 1 ? 'dictation.commaOne' : 'dictation.commas', { n: heard.commas })}</p>{/if}
        {#if item.note}<p class="cf-muted" dir="auto">{item.note}</p>{/if}
      </div>
      <div class="drill-form"><button type="button" class="btn primary" bind:this={onward} onclick={next}>{t('drill.next')}</button></div>
    {/if}
  </form>
{/if}
