<script lang="ts">
  // Two people, one phone. Players take turns on their own question from a course; only the first
  // answer counts. Nothing is saved: the person holding the phone may not be its owner.
  import { activeCourses, app, displayTitle } from '../../core/state.svelte.ts';
  import { DUEL_ROUNDS, answer, answered, duelQuestions, over, pass, player, points, ready, startDuel, winner, type Duel } from '../../core/duel.ts';
  import { studyContext } from '../../core/studyContext.ts';
  import { getBlockRenderer } from '../../blocks/registry.ts';
  import { studyRecord } from './studyStore.svelte.ts';
  import ArcadeHead from './ArcadeHead.svelte';
  import type { BlockContext, Course } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';

  const playable = $derived(
    activeCourses().filter((c) => duelQuestions(c, 1).length > 0).sort((a, b) => displayTitle(a).localeCompare(displayTitle(b)))
  );
  const last = studyRecord().course;
  let courseId = $state('');
  $effect.pre(() => {
    if (!playable.some((c) => c.id === courseId)) courseId = (playable.find((c) => c.id === last) ?? playable[0])?.id ?? '';
  });
  const course = $derived(playable.find((c) => c.id === courseId));

  let nameA = $state('');
  let nameB = $state('');
  let duel = $state<Duel | null>(null);
  let duelCourse = $state.raw<Course | null>(null);

  function start() {
    if (!course) return;
    const names: [string, string] = [nameA.trim() || t('duel.player', { n: 1 }), nameB.trim() || t('duel.player', { n: 2 })];
    duelCourse = course;
    duel = startDuel(names, duelQuestions(course, Math.floor(Math.random() * 2 ** 31)));
    window.scrollTo({ top: 0 });
  }

  function next() {
    if (duel) duel = pass(duel);
    window.scrollTo({ top: 0 });
  }

  const ctx = $derived.by<BlockContext | undefined>(() => {
    if (!duelCourse) return undefined;
    const base = studyContext(duelCourse.id, { lessonId: 'duel', itemKind: 'lesson', moduleId: null }, { freshRun: true, inTest: false, onSetContinue: next });
    return {
      ...base,
      // Fair play and nothing saved: no hints, no extra steps, no answers or mastery written.
      allowHints: false,
      askConfidence: false,
      recallFirst: false,
      askWhy: false,
      showWarmups: false,
      celebrations: false,
      getAnswer: () => undefined,
      recordAnswer: () => {},
      reportQuestion: undefined,
      editableQuestion: undefined,
      editQuestion: undefined,
      recordMasteryAttempt: (attempt) => {
        if (duel) duel = answer(duel, attempt.correct);
      }
    };
  });

  const Renderer = getBlockRenderer('quiz');
  const who = $derived(duel ? duel.names[player(duel)] : '');
  const round = $derived(duel ? Math.floor(duel.turn / 2) + 1 : 0);
  const rounds = $derived(duel ? duel.questions.length / 2 : 0);
  const win = $derived(duel && over(duel) ? winner(duel) : null);
</script>

<section class="cf-arcade cf-duel" data-testid="game-duel">
  <ArcadeHead title={t('duel.title')} />

  {#if playable.length === 0}
    <div class="cf-study-empty" data-testid="duel-empty">
      <p>{t('duel.empty')}</p>
      <a class="btn" href="#/home">{t('boss.toCourses')}</a>
    </div>
  {:else if !duel}
    <div class="cf-daily-intro">
      <p>{t('duel.intro', { n: DUEL_ROUNDS })}</p>
    </div>
    <label class="cf-daily-pick">
      <span>{t('cday.course')}</span>
      <select bind:value={courseId} data-testid="duel-course-select">
        {#each playable as c (c.id)}<option value={c.id}>{displayTitle(c)}</option>{/each}
      </select>
    </label>
    <div class="cf-duel-names">
      <label><span>{t('duel.player', { n: 1 })}</span><input type="text" maxlength="20" autocomplete="off" placeholder={t('duel.namePlaceholder')} bind:value={nameA} data-testid="duel-name-a" /></label>
      <label><span>{t('duel.player', { n: 2 })}</span><input type="text" maxlength="20" autocomplete="off" placeholder={t('duel.namePlaceholder')} bind:value={nameB} data-testid="duel-name-b" /></label>
    </div>
    <button type="button" class="btn primary" data-testid="duel-start" onclick={start}>{t('duel.start')}</button>
  {:else}
    <div class="cf-duel-score" data-testid="duel-score">
      {#each [0, 1] as const as p (p)}
        <div class="cf-duel-side" class:turn={!over(duel) && player(duel) === p}>
          <span class="cf-duel-name">{duel.names[p]}</span>
          <span class="cf-duel-points" data-testid={`duel-points-${p}`}>{points(duel, p)}</span>
          <span class="cf-duel-marks" aria-hidden="true">
            {#each duel.results as r, i (i)}{#if i % 2 === p}<span class={r === null ? '' : r ? 'r' : 'w'}></span>{/if}{/each}
          </span>
        </div>
      {/each}
    </div>

    {#if over(duel)}
      <div class="cf-daily-result" role="status" data-testid="duel-result" data-winner={win === null ? 'draw' : String(win)}>
        <p class="cf-arcade-result-title">{win === null ? t('duel.draw') : t('duel.wins', { name: duel.names[win] })}</p>
        <p class="cf-muted small">{t('duel.final', { a: points(duel, 0), b: points(duel, 1) })}</p>
        <div class="cf-arcade-result-actions">
          <button type="button" class="btn primary" data-testid="duel-rematch" onclick={start}>{t('duel.rematch')}</button>
          <button type="button" class="btn" onclick={() => (duel = null)}>{t('duel.leave')}</button>
        </div>
      </div>
    {:else if duel.handoff}
      <div class="cf-duel-handoff" data-testid="duel-handoff">
        <p class="cf-muted small">{t('duel.round', { n: round, of: rounds })}</p>
        <p class="cf-duel-pass">{duel.turn === 0 ? t('duel.first', { name: who }) : t('duel.passTo', { name: who })}</p>
        <button type="button" class="btn primary" data-testid="duel-ready" onclick={() => duel && (duel = ready(duel))}>{t('duel.ready', { name: who })}</button>
      </div>
    {:else if Renderer && ctx}
      <p class="cf-muted small">{t('duel.turnOf', { name: who, n: round, of: rounds })}</p>
      {#key duel.turn}
        <div class="cf-daily-quiz">
          <Renderer block={{ id: `duel-${duel.turn}`, type: 'quiz', questions: [duel.questions[duel.turn]] }} {ctx} />
        </div>
      {/key}
      {#if answered(duel)}
        <p class="cf-duel-verdict" class:r={duel.results[duel.turn]} role="status" data-testid="duel-verdict">{duel.results[duel.turn] ? t('duel.gotIt') : t('duel.missed')}</p>
        <button type="button" class="btn primary" data-testid="duel-next" onclick={next}>
          {duel.turn + 1 >= duel.questions.length ? t('duel.seeResult') : t('duel.next')}
        </button>
      {/if}
    {/if}
    {#if !over(duel)}<button type="button" class="btn cf-duel-stop" data-testid="duel-leave" onclick={() => (duel = null)}>{t('duel.leave')}</button>{/if}
  {/if}
</section>
