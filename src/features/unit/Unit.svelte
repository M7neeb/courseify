<script lang="ts">
  // One unit (module): the course's units in a left sidebar,
  // then breadcrumbs, "Unit N: title", unit mastery, the legend and one mastery square per skill
  // (plus the star for the unit test), an "About this unit" card and one card per lesson with its
  // Learn and Practice rows. Gating is decided by the shared `gateForItem`, so 'free' mode never
  // locks anything while still showing the recommendation.
  import { app, courseSettings, displayTitle, getCourse, navigate, saveReflection, unitMasteryFor } from '../../core/state.svelte.ts';
  import { clipsWatched, flattenCourse, lessonKind, testItemId, type FlatItem, type LessonKind } from '../../core/course-utils.ts';
  import { gateForItem, openGate, weakSkillToPractise, type Gate } from '../../core/gating.ts';
  import { MASTERY, courseSkills, itemForSkill, moduleMasteryPool, questionsToLevelUp, skillPoints, skillTitle, tierForPoints } from '../../core/mastery.ts';
  import { courseAccent } from '../../core/home.ts';
  import { STICK_DAYS, isFading, sticking } from '../../core/srs.ts';
  import { lessonDigest, unitKeyPoints } from '../../core/reflect.ts';
  import ReflectCard from '../../ui/ReflectCard.svelte';
  import type { Lesson, MasteryTier } from '../../core/types.ts';
  import MasteryIcon from '../../ui/MasteryIcon.svelte';
  import { courseDeck } from '../../core/cards.ts';
  import MasteryLegend from '../../ui/MasteryLegend.svelte';
  import NavIcon from '../../ui/NavIcon.svelte';
  import { courseTransitionName } from '../../core/navMotion.ts';
  import { t } from '../../i18n/i18n.ts';

  import { lessonQuestionCount, readingMinutes, shows } from '../../core/layout.ts';
  import { skillRetention } from '../../core/srs.ts';

  let { courseId, moduleId }: { courseId: string; moduleId: string } = $props();

  const course = $derived(getCourse(courseId));
  const cs = $derived(courseSettings(courseId));
  const deckSize = $derived(course ? courseDeck(course, cs.explanationLanguage).length : 0);
  const layout = $derived(app.settings.layout);
  const extra = $derived(shows(layout, 'extraStats'));
  const simple = $derived(layout === 'simple');
  const mod = $derived(course?.modules.find((m) => m.id === moduleId));
  const unitNumber = $derived(course && mod ? course.modules.indexOf(mod) + 1 : 0);
  const items = $derived(course ? flattenCourse(course) : []);
  const mastery = $derived(app.mastery[courseId]);
  const percent = $derived(unitMasteryFor(courseId, moduleId));
  const weakSkillId = $derived(course ? weakSkillToPractise(course, mastery, moduleId) : undefined);
  const pool = $derived(course ? moduleMasteryPool(course, moduleId) : 0);
  const skills = $derived(course ? courseSkills(course) : []);
  // Before any practice there is nothing "weak" yet, so the button says where it starts instead.
  const unitPractised = $derived(mod ? mod.lessons.some((lesson) => {
    const id = practiceSkillOf(lesson);
    return id !== undefined && skillPoints(mastery, id) > 0;
  }) : false);

  const testItem = $derived(mod ? items.find((i) => i.id === testItemId(mod.id)) : undefined);
  const testGate = $derived(gateOf(testItem));

  function examDay(date: string): string {
    const [y, m, d] = date.split('-').map(Number);
    return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12).toLocaleDateString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function flatFor(id: string): FlatItem | undefined {
    return items.find((i) => i.id === id);
  }

  function gateOf(item: FlatItem | undefined): Gate {
    return course && item ? gateForItem(course, mastery, item, cs.gatingMode) : openGate();
  }

  /** Lesson id -> skill id, when that lesson has questions worth a practice set. */
  function practiceSkillOf(lesson: Lesson): string | undefined {
    const skill = skills.find((s) => s.id === lesson.id);
    return skill && skill.questionIds.length > 0 ? skill.id : undefined;
  }

  function questionCount(skillId: string): number {
    return skills.find((s) => s.id === skillId)?.questionIds.length ?? 0;
  }

  function tierOf(skillId: string): MasteryTier {
    return tierForPoints(skillPoints(mastery, skillId));
  }

  /** A started skill that is being forgotten: worth a review soon. */
  function fading(skillId: string): boolean {
    return tierOf(skillId) !== 'not-started' && isFading(mastery, skillId);
  }

  function kindIcon(kind: LessonKind): string {
    return kind === 'video' ? 'play' : kind === 'exercise' ? 'exercise' : 'article';
  }

  function tierName(tier: MasteryTier): string {
    return t('mastery.tier.' + tier);
  }

  function gateText(gate: Gate): string {
    if (!course || gate.kind === 'open') return '';
    const skill = gate.skillId ? skillTitle(course, gate.skillId) : '';
    if (gate.kind === 'module') return t('gate.module', { percent: gate.target });
    if (gate.kind === 'test') return t('gate.test', { tier: tierName(MASTERY.gate.test), skill });
    if (gate.kind === 'exam') return t('gate.exam', { tier: tierName(MASTERY.gate.exam), skill });
    return t('gate.lesson', { tier: tierName(MASTERY.gate.lesson), skill });
  }

  function openItem(id: string) {
    navigate({ name: 'player', courseId, lessonId: id });
    window.scrollTo({ top: 0 });
  }

  function practise(skillId: string) {
    navigate({ name: 'exercise', courseId, skillId });
    window.scrollTo({ top: 0 });
  }

  function practiseWeak() {
    if (!course || !weakSkillId) return;
    const item = itemForSkill(course, weakSkillId);
    if (item) openItem(item.id);
  }

  /** Memory strength of a skill in percent, or null before its first answer. */
  function memoryOf(skillId: string): number | null {
    const r = skillRetention(mastery, skillId);
    return r === undefined ? null : Math.round(r * 100);
  }

  const unitTotals = $derived.by(() => {
    if (!mod) return { lessons: 0, questions: 0, minutes: 0 };
    return {
      lessons: mod.lessons.length,
      questions: mod.lessons.reduce((n, l) => n + lessonQuestionCount(l), 0),
      minutes: mod.lessons.reduce((n, l) => n + readingMinutes(l, cs.explanationLanguage, cs.explanationLevel), 0)
    };
  });

  function openUnit(id: string) {
    navigate({ name: 'unit', courseId, moduleId: id });
    window.scrollTo({ top: 0 });
  }
  /** The whole unit waits for the one before it: said once, not for every lesson. */
  const shut = $derived.by(() => {
    const gates = mod?.lessons.filter((l) => l.blocks.length > 0).map((l) => gateOf(flatFor(l.id))) ?? [];
    return gates.length > 0 && gates.every((g) => g.locked && g.kind === 'module') ? gates[0]! : null;
  });
  const before = $derived(course && mod ? course.modules[course.modules.indexOf(mod) - 1] : undefined);
  /** The first lesson that is still to do, and the first one done that can go up a step. */
  const nextId = $derived(mod?.lessons.find((l) => l.blocks.length > 0 && !(app.progress[courseId]?.completedLessons ?? []).includes(l.id) && !gateOf(flatFor(l.id)).locked)?.id);
  const levelId = $derived(mod?.lessons.find((l) => { const id = practiceSkillOf(l); return id && tierOf(id) !== 'mastered'; })?.id);
</script>

{#if !course}
  <main class="cf-page cf-page-narrow cf-empty">
    <h1>{t('unit.noCourse')}</h1>
    <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'home' })}>{t('player.back')}</button>
  </main>
{:else if !mod}
  <main class="cf-page cf-page-narrow cf-empty">
    <h1>{t('unit.notFound')}</h1>
    <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'home' })}>{t('player.back')}</button>
  </main>
{:else}
  {#snippet unitList()}
    <ol class="cf-unit-list">
      {#each course.modules as unit, index (unit.id)}
        {@const unitPct = unitMasteryFor(courseId, unit.id)}
        <li>
          <button type="button" class:active={unit.id === mod.id} aria-current={unit.id === mod.id ? 'page' : undefined} onclick={() => openUnit(unit.id)}>
            <span class="cf-unit-number">{t('unit.label', { n: index + 1 })}{#if unitPct !== null && unitPct > 0}<span class="cf-unit-pct">{unitPct}%</span>{/if}</span>
            <span class="cf-unit-name">{unit.title}</span>
            {#if unitPct !== null && unitPct > 0}
              <span class="cf-progress cf-unit-side-bar" aria-hidden="true"><span style:width={unitPct + '%'}></span></span>
            {/if}
          </button>
        </li>
      {/each}
    </ol>
  {/snippet}

  <div class="cf-unit-layout">
    <aside class="cf-unit-side" aria-label={t('unit.courseUnits')}>
      <div class="cf-unit-course">
        <span class="cf-course-dot" style:background={courseAccent(course.id)} aria-hidden="true"></span>
        <div style:view-transition-name={courseTransitionName(course.id)}>
          <p class="cf-unit-course-title">{displayTitle(course)}</p>
          <p class="cf-unit-course-count">{course.modules.length === 1 ? t('unit.countOne') : t('unit.count', { n: course.modules.length })}</p>
        </div>
      </div>
      {@render unitList()}
    </aside>

    <main class="cf-unit-main">
      <nav class="cf-breadcrumb" aria-label={t('unit.breadcrumb')}>
        <a href="#/home" aria-label={t('unit.home')}><NavIcon name="home" size={16} /></a>
        {#if course.subject}<span class="cf-crumb cf-crumb-subject"><span class="cf-crumb-sep" aria-hidden="true">•</span>{course.subject}</span>{/if}
        <span class="cf-crumb"><span class="cf-crumb-sep" aria-hidden="true">•</span><button type="button" class="cf-link" onclick={() => openUnit(course.modules[0]?.id ?? mod.id)}>{displayTitle(course)}</button></span>
      </nav>

      <h1 class="cf-unit-title">{t('unit.heading', { n: unitNumber, title: mod.title })}</h1>
      {#if mod.summary && shows(layout, 'aboutCards')}<p class="cf-unit-about">{mod.summary}</p>{/if}
      <div class="cf-unit-meta">
        {#if percent !== null}
          <div class="cf-unit-meter">
            <span class="cf-progress cf-unit-bar" role="progressbar" aria-valuenow={percent} aria-valuemin="0" aria-valuemax="100" aria-labelledby="cf-unit-mastery"><span style:width={percent + '%'}></span></span>
            <p class="cf-unit-mastery" id="cf-unit-mastery">{t('unit.masteryLine', { percent })}</p>
          </div>
        {/if}
        <a class="cf-course-settings-link" href={'#/settings/' + encodeURIComponent(courseId)}><NavIcon name="settings" size={15} /> {t('course.settings')}</a>
      </div>
      {#if extra}
        <p class="cf-muted cf-small cf-unit-totals">{t('unit.totals', { lessons: unitTotals.lessons, questions: unitTotals.questions, minutes: unitTotals.minutes })}</p>
      {/if}

      {#if shows(layout, 'skillRow')}
      <div class="cf-skill-row">
        {#each mod.lessons as lesson (lesson.id)}
          {@const skillId = practiceSkillOf(lesson)}
          {#if skillId}
            {@const label = `${lesson.title}: ${tierName(tierOf(skillId))}${fading(skillId) ? ` (${t('srs.reviewSoon')})` : ''}`}
            {@const locked = gateOf(flatFor(lesson.id)).locked}
            <button type="button" class="cf-skill-btn" class:cf-fading={fading(skillId)} disabled={locked} onclick={() => practise(skillId)} title={locked ? `${label} (${t('gate.locked')})` : label}>
              <MasteryIcon tier={tierOf(skillId)} {label} />
            </button>
          {/if}
        {/each}
        {#if mod.test}
          <button type="button" class="cf-skill-btn" disabled={testGate.locked} onclick={() => testItem && openItem(testItem.id)} title={t('mastery.legend.test')}>
            <MasteryIcon kind="test" label={t('mastery.legend.test')} />
          </button>
        {/if}
      </div>
      {/if}


      {#if weakSkillId}
        <button type="button" class="cf-btn cf-btn-secondary cf-weak" onclick={practiseWeak}>{t(unitPractised ? 'gate.practiseWeak' : 'gate.practiseFirst')}</button>
      {/if}

      <details class="cf-unit-mobile-list">
        <summary>{t('unit.courseUnits')}</summary>
        {@render unitList()}
      </details>


      {#if shut}
        <div class="cf-unit-shut" role="note">
          <NavIcon name="lock" size={20} />
          <p>{gateText(shut)} {t('gate.current', { current: shut.current, target: shut.target })}</p>
          {#if before}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => openUnit(before.id)}>{t('unit.toBefore', { title: before.title })}</button>{/if}
        </div>
      {/if}
      {#if mod.lessons.length === 0}
        <p class="cf-muted">{t('unit.noLessons')}</p>
      {/if}

      {#each mod.lessons as lesson (lesson.id)}
        {@const gate = gateOf(flatFor(lesson.id))}
        {@const kind = lessonKind(lesson)}
        {@const skillId = practiceSkillOf(lesson)}
        {#if simple}
          <section class="cf-card cf-lesson-card cf-lesson-simple">
            <div class="cf-lesson-simple-text">
              <h2>{lesson.title}</h2>
              {#if skillId}<p class="cf-small"><MasteryIcon tier={tierOf(skillId)} size={16} /> {tierName(tierOf(skillId))}</p>{/if}
              {#if gate.locked}<p class="cf-gate"><NavIcon name="lock" size={13} /><span>{gateText(gate)}</span></p>{/if}
            </div>
            {#if !gate.locked}
              <div class="cf-lesson-simple-actions">
                <button type="button" class="cf-btn cf-btn-primary cf-btn-big" onclick={() => openItem(lesson.id)}>{t('unit.open')}</button>
                {#if skillId}<button type="button" class="cf-btn cf-btn-secondary cf-btn-big" onclick={() => practise(skillId)}>{t('unit.practiceSkill')}</button>{/if}
              </div>
            {/if}
          </section>
        {:else}
        <section class="cf-lesson-block" class:locked={gate.locked} class:next={lesson.id === nextId}>
          <span class="cf-lesson-mark" aria-hidden="true">{#if gate.locked}<NavIcon name="lock" size={18} />{:else if skillId}<MasteryIcon tier={tierOf(skillId)} size={26} />{:else}<NavIcon name={kindIcon(kind)} size={20} />{/if}</span>
          <div class="cf-lesson-about">
            {#if lesson.id === nextId}<p class="cf-lesson-next">{t(app.progress[courseId]?.completedLessons.length ? 'unit.next' : 'unit.startHere')}</p>{/if}
            <h2>{#if gate.locked}{lesson.title}{:else}<button type="button" class="cf-link cf-learn-link" onclick={() => openItem(lesson.id)}>{lesson.title}</button>{/if}</h2>
            {#if lesson.goal}<p>{lesson.goal}</p>{/if}
            <p class="cf-muted cf-small">
              {#if kind === 'video' && clipsWatched(lesson, app.progress[courseId]?.videos)}<span class="cf-watched"><NavIcon name="check" size={13} />{t('unit.watched')}</span>{:else}{t('unit.type.' + kind)}{/if}{#if skillId}, {tierName(tierOf(skillId))}{#if fading(skillId)}<span class="cf-review-soon">{t('srs.reviewSoon')}</span>{/if}{/if}
            </p>
            {#if skillId && sticking(mastery, skillId).started > 0}<p class="cf-small cf-muted" data-testid="skill-locked" title={t('srs.lockedHint', { days: STICK_DAYS })}>{t('srs.locked', { n: sticking(mastery, skillId).stuck, m: sticking(mastery, skillId).started })}</p>{/if}
            {#if extra}
              <p class="cf-small cf-muted">{t('unit.lessonExtra', { minutes: readingMinutes(lesson, cs.explanationLanguage, cs.explanationLevel), n: lessonQuestionCount(lesson) })}</p>
              {#if skillId}
                {@const memory = memoryOf(skillId)}
                <p class="cf-small cf-muted">{t('unit.skillExtra', { points: skillPoints(mastery, skillId), max: MASTERY.points.mastered })}{#if memory !== null}{', '}{t('unit.memory', { percent: memory })}{/if}</p>
              {/if}
            {/if}
            {#if gate.locked && shut}<!-- said once above -->
            {:else if gate.locked}
              <p class="cf-gate"><span>{gateText(gate)} {t('gate.current', { current: gate.current, target: gate.target })}</span></p>
            {:else}
              {#if gate.recommended}<p class="cf-muted cf-small">{t('gate.recommended', { requirement: gateText(gate) })}</p>{/if}
              {#if skillId && tierOf(skillId) !== 'mastered' && (extra || lesson.id === levelId)}<p class="cf-small cf-levelup">{t('unit.levelUp', { n: questionsToLevelUp(questionCount(skillId)), m: questionCount(skillId) })}</p>{/if}
            {/if}
          </div>
          {#if !gate.locked && skillId}<button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={() => practise(skillId)}>{t('unit.practiceSkill')}</button>{/if}
        </section>
        {/if}
      {/each}

      {#if mod.test}
        <section class="cf-card cf-test-card">
          <MasteryIcon kind="test" size={32} />
          <div class="cf-test-text">
            <h2>{t('mastery.legend.test')}</h2>
            <p class="cf-muted">{t('mastery.pointsAvailable', { n: pool })}</p>
            {#if testGate.locked}
              <p class="cf-gate"><NavIcon name="lock" size={13} /><span>{gateText(testGate)} {t('gate.current', { current: testGate.current, target: testGate.target })}</span></p>
            {:else if testGate.recommended}
              <p class="cf-muted cf-small">{t('gate.recommended', { requirement: gateText(testGate) })}</p>
            {/if}
          </div>
          {#if !testGate.locked}
            <button type="button" class="cf-btn cf-btn-primary" onclick={() => testItem && openItem(testItem.id)}>{t('unit.testCta')}</button>
          {/if}
        </section>
      {/if}

      {#if cs.showReflect && mod.lessons.some((l) => l.blocks.length > 0)}
        {@const lang = cs.explanationLanguage}
        {#key mod.id}
          <ReflectCard
            scope="unit"
            topic={mod.title}
            points={unitKeyPoints(mod, lang)}
            source={mod.lessons.map((l) => `# ${l.title}\n${lessonDigest(l, lang, 2500)}`).join('\n\n').slice(0, 9000)}
            {lang}
            reflection={app.progress[courseId]?.reflections?.['unit:' + mod.id]}
            onSave={(patch) => saveReflection(courseId, 'unit:' + mod.id, patch)}
          />
        {/key}
      {/if}

      {#if shows(layout, 'masteryLegend')}<MasteryLegend />{/if}
      <h2 class="cf-unit-more-title">{t('unit.more')}</h2>
      <div class="cf-unit-more">
      {#if deckSize > 0}
        <section class="cf-card cf-test-card cf-challenge-card">
          <MasteryIcon kind="quiz" size={32} />
          <div class="cf-test-text">
            <h2>{t('cards.title')}</h2>
            <p class="cf-muted">{t('cards.cardText', { n: deckSize })}</p>
          </div>
          <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'cards', courseId })}>{t('cards.cta')}</button>
        </section>
      {/if}

      <section class="cf-card cf-test-card cf-challenge-card">
        <span class="cf-sheet-icon"><NavIcon name="article" size={22} /></span>
        <div class="cf-test-text">
          <h2>{t('sheet.title')}</h2>
          <p class="cf-muted">{t('sheet.cardText')}</p>
        </div>
        <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'sheet', courseId, moduleId: mod.id })}>{t('sheet.cta')}</button>
      </section>

      <section class="cf-card cf-test-card cf-challenge-card">
        <MasteryIcon kind="test" size={32} />
        <div class="cf-test-text">
          <h2>{t('challenge.title')}</h2>
          <p class="cf-muted">{t('challenge.cardText')}</p>
        </div>
        <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'challenge', courseId })}>{t('challenge.cta')}</button>
      </section>

      <section class="cf-card cf-test-card cf-challenge-card">
        <MasteryIcon kind="test" size={32} />
        <div class="cf-test-text">
          <h2>{t('exam.title')}</h2>
          <p class="cf-muted">{t('exam.cardText')}</p>
          <p class="cf-small">
            {#if app.meta[courseId]?.examDate}{t('plan.examOn', { date: examDay(app.meta[courseId]?.examDate ?? '') })} {/if}
            <a href={'#/settings/' + encodeURIComponent(courseId)}>{app.meta[courseId]?.examDate ? t('plan.change') : t('plan.setDate')}</a>
          </p>
        </div>
        <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'exam', courseId })}>{t('exam.cta')}</button>
      </section>
      </div>
    </main>
  </div>
{/if}
