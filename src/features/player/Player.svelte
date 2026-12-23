<script lang="ts">
  import { untrack } from 'svelte';
  import {
    app,
    courseSettings,
    displayTitle,
    getCourse,
    navigate,
    recordActivity,
    saveReflection,
    updateProgress,
    updateCourseSettings,
    updateSettings
  } from '../../core/state.svelte.ts';
  import { blockLanguages, type Lang } from '../../core/localize.ts';
  import { flattenCourse } from '../../core/course-utils.ts';
  import { gateForItem, openGate } from '../../core/gating.ts';
  import { MASTERY, courseSkills, itemForSkill, skillTitle } from '../../core/mastery.ts';
  import { studyContext } from '../../core/studyContext.ts';
  import { lessonDigest, lessonKeyPoints } from '../../core/reflect.ts';
  import ReflectCard from '../../ui/ReflectCard.svelte';
  import NewCard from '../../ui/cards/NewCard.svelte';
  import { autoPretest } from '../../core/pretest.ts';
  import { lessonRecall } from '../../core/recall.ts';
  import { lessonQuestionCount, readingMinutes, shows } from '../../core/layout.ts';
  import type { Block, BlockContext, MasteryTier, Question } from '../../core/types.ts';
  import { getBlockRenderer } from '../../blocks/registry.ts';
  import UnknownBlock from '../../blocks/unknown/UnknownBlock.svelte';
  import NavIcon from '../../ui/NavIcon.svelte';
  import OpenAll from '../../ui/OpenAll.svelte';
  import ReadAloud from '../../ui/ReadAloud.svelte';
  import { lessonSpeech } from '../../core/speech.ts';
  import { deviceSpeaks, inlineVoice } from '../../ui/voice.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { courseId, lessonId }: { courseId: string; lessonId?: string } = $props();

  const course = $derived(getCourse(courseId));
  const items = $derived(course ? flattenCourse(course) : []);
  const progress = $derived(app.progress[courseId]);
  const completed = $derived(new Set(progress?.completedLessons ?? []));
  const upNext = $derived(items.find((i) => !completed.has(i.id)));

  // Lessons unlock in order but any lesson can be opened: the URL decides, then the saved position.
  const speechAvailable = deviceSpeaks();
  // In a course that explains German in Urdu, one voice can't read the page; its German words are tapped instead.
  const tapVoice = $derived(inlineVoice(courseId));
  const current = $derived(
    items.find((i) => i.id === lessonId) ??
      items.find((i) => i.id === progress?.position?.lessonId) ??
      upNext ??
      items[0]
  );
  const index = $derived(current ? items.findIndex((i) => i.id === current.id) : -1);
  const prev = $derived(index > 0 ? items[index - 1] : undefined);
  const next = $derived(index >= 0 && index < items.length - 1 ? items[index + 1] : undefined);
  const finished = $derived(items.length > 0 && items.every((i) => completed.has(i.id)));
  const unit = $derived(course?.modules.find((m) => m.id === current?.moduleId));
  const unitNumber = $derived(course && unit ? course.modules.indexOf(unit) + 1 : 0);
  // The DE/EN switch only appears when this lesson really has content in both languages.
  const languages = $derived(current ? blockLanguages(current.blocks) : []);

  // Settings inside this course: the course's own choices on top of the app settings.
  const cs = $derived(courseSettings(courseId));
  // Guess-first warm-up made from the lesson's own questions when the lesson has none of its own.
  const warmup = $derived(current && current.kind === 'lesson' && cs.showWarmups ? autoPretest(current.id, current.blocks) : null);

  // Due questions from earlier lessons, picked once when the lesson opens: answering one makes it
  // no longer due, and the set must not shrink while the learner is in it.
  let recall = $state.raw<{ lessonId: string; questions: Question[] } | null>(null);
  $effect(() => {
    const id = current?.kind === 'lesson' ? current.id : undefined;
    const on = cs.lessonRecall;
    untrack(() => {
      const c = course;
      const questions = id && on && c ? lessonRecall(c, app.mastery[courseId], id) : [];
      recall = id && questions.length > 0 ? { lessonId: id, questions } : null;
    });
  });
  const recallBlock = $derived<Block | null>(recall ? { id: 'recall-' + recall.lessonId, type: 'quiz', questions: recall.questions } : null);
  // Answers here are reviews: they count for the question's own lesson, never complete this one.
  const recallCtx = $derived(
    recall
      ? studyContext(courseId, { lessonId: 'review', itemKind: 'lesson', moduleId: null }, { freshRun: true, inTest: false, onSetContinue: () => (recall = null) })
      : undefined
  );

  function setLanguage(lang: Lang) {
    // A course that has its own language keeps the switch to itself.
    const own = app.settings.courseOverrides?.[courseId];
    if (own?.explanationLanguage || own?.questionLanguage) void updateCourseSettings(courseId, { explanationLanguage: lang, questionLanguage: lang });
    else void updateSettings({ explanationLanguage: lang, questionLanguage: lang });
  }

  let notes = $state('');
  let noteSaveTimer: ReturnType<typeof setTimeout> | undefined;

  async function saveNote(targetCourseId: string, id: string, value: string) {
    await updateProgress(targetCourseId, (p) => {
      p.notes ??= {};
      if (value.trim().length > 0) p.notes[id] = value;
      else delete p.notes[id];
    });
  }

  function queueNoteSave(targetCourseId: string, id: string, value: string) {
    clearTimeout(noteSaveTimer);
    noteSaveTimer = setTimeout(() => void saveNote(targetCourseId, id, value), 500);
  }

  function flushNoteSave(targetCourseId: string, id: string, value: string) {
    clearTimeout(noteSaveTimer);
    void saveNote(targetCourseId, id, value);
  }

  // The reading line is a scroll-driven animation in CSS. Firefox (and Safari before 26) cannot
  // run those, so there the page's scroll sets how far it is filled.
  const readByScript = typeof CSS !== 'undefined' && !CSS.supports('animation-timeline: scroll()');
  let read = $state(0);
  $effect(() => {
    if (!readByScript) return;
    let queued = 0;
    const measure = () => {
      queued = 0;
      const room = document.documentElement.scrollHeight - window.innerHeight;
      read = room > 0 ? Math.min(1, Math.max(0, window.scrollY / room)) : 0;
    };
    const onScroll = () => {
      if (!queued) queued = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(queued);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  });

  $effect(() => {
    const id = current?.kind === 'lesson' ? current.id : undefined;
    if (!id) {
      notes = '';
      return;
    }
    const targetCourseId = courseId;
    const saved = untrack(() => app.progress[targetCourseId]?.notes?.[id] ?? '');
    notes = saved;
    return () => {
      untrack(() => {
        clearTimeout(noteSaveTimer);
        if (notes !== saved) void saveNote(targetCourseId, id, notes);
      });
    };
  });

  function itemTitle(item: { kind: string; title: string }): string {
    if (item.kind === 'test') return t('mastery.legend.test');
    if (item.kind === 'exam') return t('exam.final');
    return item.title;
  }

  // Remember where you are. Only the lesson id is tracked here; saving is not.
  $effect(() => {
    const id = current?.id;
    if (!id) return;
    untrack(() => {
      void updateProgress(courseId, (p) => {
        p.position = { lessonId: id };
      });
    });
  });

  const ctx = $derived<BlockContext | undefined>(
    current
      ? studyContext(
          courseId,
          { lessonId: current.id, itemKind: current.kind, moduleId: current.moduleId },
          {
            media: true,
            onSetContinue: () => {
              if (next) go(next.id);
              else window.scrollTo({ top: 0 });
            }
          }
        )
      : undefined
  );


  // Gating: what has to be reached before this lesson, test or exam may be opened. In 'free' mode
  // nothing is locked, but the requirement still comes back as a recommendation.
  const gate = $derived(
    course && current ? gateForItem(course, app.mastery[courseId], current, cs.gatingMode) : openGate()
  );

  // The skill a lesson practises: the lesson's own questions. Tests and exams have no single skill.
  const currentSkill = $derived.by(() => {
    const c = course;
    const item = current;
    if (!c || !item || item.kind !== 'lesson') return undefined;
    const skill = courseSkills(c).find((s) => s.id === item.id);
    return skill && skill.questionIds.length > 0 ? skill : undefined;
  });

  function practiseSkill(id: string) {
    navigate({ name: 'exercise', courseId, skillId: id });
    window.scrollTo({ top: 0 });
  }

  function tierName(tier: MasteryTier): string {
    return t('mastery.tier.' + tier);
  }

  const gateText = $derived.by(() => {
    if (gate.kind === 'open' || !course) return '';
    const skill = gate.skillId ? skillTitle(course, gate.skillId) : '';
    if (gate.kind === 'module') return t('gate.module', { percent: gate.target });
    if (gate.kind === 'test') return t('gate.test', { tier: tierName(MASTERY.gate.test), skill });
    if (gate.kind === 'exam') return t('gate.exam', { tier: tierName(MASTERY.gate.exam), skill });
    return t('gate.lesson', { tier: tierName(MASTERY.gate.lesson), skill });
  });

  function practiseWeak() {
    if (!course || !gate.weakSkillId) return;
    const item = itemForSkill(course, gate.weakSkillId);
    if (item) go(item.id);
  }

  function go(id: string) {
    navigate({ name: 'player', courseId, lessonId: id });
    window.scrollTo({ top: 0 });
  }

  function onPlayerKeydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName))) return;
    if (event.key === 'Escape' && app.focusMode) {
      app.focusMode = false;
      return;
    }
    if (event.key.toLowerCase() === 'f') {
      app.focusMode = !app.focusMode;
      return;
    }
    if (event.key === 'ArrowLeft' && prev) go(prev.id);
    if (event.key === 'ArrowRight' && next) go(next.id);
  }

  async function completeAndContinue() {
    if (!current) return;
    const id = current.id;
    const alreadyDone = completed.has(id);
    const here = location.hash;
    await updateProgress(courseId, (p) => {
      if (!p.completedLessons.includes(id)) p.completedLessons.push(id);
    });
    if (!alreadyDone) void recordActivity('lesson');
    // Whoever left while it was being saved is not pulled back into the course.
    if (location.hash !== here) return;
    if (next) go(next.id);
    else window.scrollTo({ top: 0 });
  }

  const isSaved = $derived(!!current && !!progress?.bookmarks?.includes(current.id));

  async function toggleSaved() {
    if (!current) return;
    const id = current.id;
    await updateProgress(courseId, (p) => {
      const saved = p.bookmarks ?? [];
      p.bookmarks = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
    });
  }

  async function markNotDone() {
    if (!current) return;
    const id = current.id;
    await updateProgress(courseId, (p) => {
      p.completedLessons = p.completedLessons.filter((x) => x !== id);
    });
  }
</script>

<svelte:window onkeydown={onPlayerKeydown} />

{#if !course}
  <section class="cf-empty">
    <h1>{t('player.notFound')}</h1>
    <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'home' })}>{t('player.back')}</button>
  </section>
{:else if !current}
  <section class="cf-empty">
    <h1>{t('player.noContent')}</h1>
    <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'home' })}>{t('player.back')}</button>
  </section>
{:else}
  <nav class="cf-breadcrumb" aria-label={t('unit.breadcrumb')}>
    <a href="#/home" aria-label={t('unit.home')}><NavIcon name="home" size={16} /></a>
    {#if course.subject}<span class="cf-crumb cf-crumb-subject"><span class="cf-crumb-sep" aria-hidden="true">•</span>{course.subject}</span>{/if}
    <span class="cf-crumb-sep" aria-hidden="true">•</span>
    {#if unit}
      {@const unitId = unit.id}
      <button type="button" class="cf-link" onclick={() => navigate({ name: 'unit', courseId, moduleId: course.modules[0]?.id ?? unitId })}>{displayTitle(course)}</button>
      <span aria-hidden="true">•</span>
      <button type="button" class="cf-link" onclick={() => navigate({ name: 'unit', courseId, moduleId: unitId })}>{t('unit.label', { n: unitNumber })}</button>
    {:else}
      <span class="cf-crumb">{displayTitle(course)}</span>
    {/if}
  </nav>

  <header class="cf-lesson-head">
    <h1>{itemTitle(current)}</h1>
    {#if current.goal}<p class="cf-lesson-goal">{current.goal}</p>{/if}
    {#if shows(app.settings.layout, 'extraStats')}
      <p class="cf-muted cf-small">{t('unit.lessonExtra', { minutes: readingMinutes(current, cs.explanationLanguage, cs.explanationLevel), n: lessonQuestionCount(current) })}</p>
    {/if}
  </header>

  {#if gate.locked}
    <section class="cf-card cf-gate-card" aria-label={t('gate.locked')}>
      <p class="cf-gate-title"><NavIcon name="lock" size={18} /> {t('gate.locked')}</p>
      <p>{gateText}</p>
      <p class="cf-muted cf-small">{t('gate.current', { current: gate.current, target: gate.target })}</p>
      {#if gate.kind !== 'module'}<p class="cf-muted cf-small">{t('gate.winBack')}</p>{/if}
      <div class="cf-actions">
        {#if gate.weakSkillId}<button type="button" class="cf-btn cf-btn-primary" onclick={practiseWeak}>{t('gate.practiseWeak')}</button>{/if}
        <OpenAll {courseId} />
      </div>
    </section>
  {:else}
    <div class="cf-lesson-tools">
      {#if languages.length > 1}
        <div class="cf-segmented" role="group" aria-label={t('player.language')}>
          {#each languages as lang (lang)}
            <button type="button" aria-pressed={cs.explanationLanguage === lang} onclick={() => setLanguage(lang)} aria-label={t('lang.' + lang)}><span class="cf-lang-full">{t('lang.' + lang)}</span><span class="cf-lang-short" aria-hidden="true">{lang.toUpperCase()}</span></button>
          {/each}
        </div>
      {/if}
      <div class="cf-lesson-actions">
        {#if currentSkill}
          {@const skill = currentSkill}
          <button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={() => practiseSkill(skill.id)} aria-label={t('exercise.practise')}><span class="cf-lang-full">{t('exercise.practise')}</span><span class="cf-lang-short" aria-hidden="true">{t('unit.practiceSkill')}</span></button>
        {/if}
        <a class="cf-btn cf-btn-ghost cf-btn-small cf-btn-icon" href={'#/settings/' + encodeURIComponent(courseId)}><NavIcon name="settings" size={18} /><span class="cf-tool-text">{t('course.settings')}</span></a>
        {#if speechAvailable && !tapVoice}
          {#key current.id}<ReadAloud markdown={lessonSpeech(current, cs.explanationLanguage, cs.explanationLevel)} lang={cs.explanationLanguage} />{/key}
        {/if}
        {#if current.kind === 'lesson'}
          <button type="button" class="cf-btn cf-btn-ghost cf-btn-small cf-btn-icon" aria-pressed={isSaved} onclick={toggleSaved}><NavIcon name="bookmark" size={18} /><span class="cf-tool-text">{isSaved ? t('player.saved') : t('player.save')}</span></button>
        {/if}
        <button type="button" class="cf-btn cf-btn-ghost cf-btn-small cf-btn-icon" aria-pressed={app.focusMode} onclick={() => (app.focusMode = !app.focusMode)}>
          <NavIcon name="expand" size={18} /><span class="cf-tool-text">{app.focusMode ? t('player.exitFocus') : t('player.focus')}</span>
        </button>
      </div>
    </div>

    {#if tapVoice && speechAvailable}<p class="cf-muted cf-small cf-say-hint"><NavIcon name="volume" size={16} />{t('say.hint')}</p>{/if}

    {#if gate.recommended}
      <p class="cf-recommend">
        {gate.kind === 'module' ? t('gate.buildsUnit') : gate.skillId ? t('gate.builds', { skill: skillTitle(course, gate.skillId) }) : t('gate.buildsUnit')}
        {#if gate.weakSkillId}
          <button type="button" class="cf-link" onclick={practiseWeak}>{t('gate.practiseWeak')}</button>
        {/if}
      </p>
    {/if}

    <div class="cf-read-line" class:by-script={readByScript} style:--read={readByScript ? read : undefined} aria-hidden="true"></div>
    <article class="cf-lesson-page">
      <div class="lesson-content">
        {#if recallBlock && recallCtx}
          {@const RecallRenderer = getBlockRenderer('quiz')}
          <section class="cf-recall" aria-labelledby="recall-title">
            <div class="cf-recall-head">
              <h2 id="recall-title">{t('player.recallTitle')}</h2>
              <button type="button" class="cf-link" onclick={() => (recall = null)}>{t('player.recallHide')}</button>
            </div>
            <p class="cf-muted cf-small">{t('player.recallHint')}</p>
            {#key recallBlock.id}{#if RecallRenderer}<RecallRenderer block={recallBlock} ctx={recallCtx} />{/if}{/key}
          </section>
        {/if}
        {#if warmup && ctx}
          {@const WarmupRenderer = getBlockRenderer(warmup.type)}
          {#if WarmupRenderer}<WarmupRenderer block={warmup} {ctx} />{/if}
        {/if}
        {#each current.blocks as block (block.id)}
          {@const Renderer = getBlockRenderer(block.type)}
          {#if Renderer && ctx}
            <Renderer {block} {ctx} />
          {:else}
            <UnknownBlock {block} />
          {/if}
        {:else}
          <p class="cf-muted">{t('player.noContent')}</p>
        {/each}
      </div>

      {#if current.kind === 'lesson' && cs.showReflect && course}
        {@const lesson = course.modules.flatMap((m) => m.lessons).find((l) => l.id === current.id)}
        {#if lesson && lesson.blocks.length > 0}
          {#key current.id}
            <ReflectCard
              topic={lesson.title}
              points={lessonKeyPoints(lesson, cs.explanationLanguage)}
              source={lessonDigest(lesson, cs.explanationLanguage)}
              lang={cs.explanationLanguage}
              reflection={progress?.reflections?.[lesson.id]}
              onSave={(patch) => saveReflection(courseId, lesson.id, patch)}
            />
          {/key}
        {/if}
      {/if}

      {#if current.kind === 'lesson'}
        <section class="cf-card cf-notes" aria-labelledby="lesson-notes-title">
          <h2 id="lesson-notes-title">{t('notes.lessonTitle')}</h2>
          <label for="lesson-notes" class="cf-muted cf-small">{t('notes.lessonLabel')}</label>
          <textarea
            id="lesson-notes"
            class="lesson-notes-area"
            rows="4"
            bind:value={notes}
            placeholder={t('notes.lessonPlaceholder')}
            oninput={() => queueNoteSave(courseId, current.id, notes)}
            onblur={() => flushNoteSave(courseId, current.id, notes)}
          ></textarea>
          <p class="cf-small"><a href="#/notes">{t('mynotes.link')}</a></p>
          {#if course}
            <details class="cf-mycards-paste">
              <summary>{t('mycards.fromLesson')}</summary>
              <NewCard deck={displayTitle(course)} />
              <p class="cf-small"><a href="#/my-cards">{t('mycards.title')}</a></p>
            </details>
          {/if}
        </section>
      {/if}

      <footer class="cf-lesson-nav">
        {#if prev}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => go(prev.id)}>{t('player.prev')}</button>{/if}
        <span class="cf-lesson-nav-spacer"></span>
        {#if completed.has(current.id)}
          <button type="button" class="cf-btn cf-btn-ghost" onclick={markNotDone}>{t('player.markNotDone')}</button>
          {#if next}<button type="button" class="cf-btn cf-btn-primary" onclick={() => go(next.id)}>{t('player.next')}</button>{/if}
        {:else}
          <button type="button" class="cf-btn cf-btn-primary" onclick={completeAndContinue}>
            {next ? t('player.complete') : t('player.completeLast')}
          </button>
        {/if}
      </footer>

      {#if finished}<p class="cf-finished" role="status">{t('player.finished')}</p>{/if}
      <p class="cf-shortcuts cf-keys-only">{t('player.shortcuts')}</p>
    </article>
  {/if}
{/if}
