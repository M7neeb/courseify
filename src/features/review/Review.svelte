<script lang="ts">
  // Review: today's spaced reviews (every answered question comes back when it is about to be
  // forgotten, capped per day) and the mistakes list (every question whose latest answer is
  // wrong). Each practice run is frozen when it starts, so answering never reshuffles it.
  import { activeCourses, app, displayTitle, getCourse, navigate } from '../../core/state.svelte.ts';
  import { groupMistakes, indexQuestions, listMistakes, mistakesToBlock, type MistakeEntry } from '../../core/mistakes.ts';
  import { STICK_DAYS, dueCards, examBoost, reviewedToday, slippingSkills, reviewsAhead, sticking, todayQueue, type DueCard } from '../../core/srs.ts';
  import { skillTitle } from '../../core/mastery.ts';
  import { examFocus } from '../../core/goals.ts';
  import { todaysCards } from '../../core/ownCards.ts';
  import { loadOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { dayKey } from '../../core/activity.ts';
  import { studyContext } from '../../core/studyContext.ts';
  import { getBlockRenderer } from '../../blocks/registry.ts';
  import type { Block, BlockContext, Question } from '../../core/types.ts';
  import { slippingPrompt, slippingQuestions } from '../../core/reports.ts';
  import { focusSkills } from '../../core/progressView.ts';
  import { lastDays } from '../../core/activity.ts';
  import { copyText } from '../../ui/clipboard.ts';
  import MasteryIcon from '../../ui/MasteryIcon.svelte';
  import NavIcon from '../../ui/NavIcon.svelte';
  import { t } from '../../i18n/i18n.ts';

  type Mode = 'list' | 'due' | 'mistakes';
  let mode = $state<Mode>('list');
  let session = $state.raw<MistakeEntry[]>([]);
  let dueSession = $state.raw<{ courseId: string; questions: Question[] }[]>([]);

  const active = $derived(activeCourses());
  const mistakes = $derived(listMistakes(active, app.progress, app.settings.questionLanguage));
  const groups = $derived(groupMistakes(mistakes));
  const practiceGroups = $derived(groupMistakes(session));
  const total = $derived(mistakes.length);

  const indexes = $derived(new Map(app.courses.map((course) => [course.id, indexQuestions(course)])));
  const queue = $derived.by(() => {
    const now = new Date();
    const focus = examFocus(active, app.meta, dayKey(now));
    const due = dueCards(active, app.mastery, (courseId, qid) => indexes.get(courseId)?.has(qid) === true, now, focus, (courseId, qid) => indexes.get(courseId)?.get(qid)?.question.variantGroup);
    return todayQueue(due, reviewedToday(app.mastery, now), app.settings.dailyReviewLimit, examBoost(due, focus));
  });

  void loadOwnCards().catch(() => {});
  const ownReady = $derived.by(() => {
    const { due, fresh } = todaysCards(own.cards);
    return due.length + fresh.length;
  });

  const ownLine = $derived(ownReady === 1 ? t('mycards.reviewLineOne') : t('mycards.reviewLine', { n: ownReady }));

  /** Begun, but not yet at home in. */
  const weak = $derived(focusSkills(active, app.mastery, 3));
  const focusMinutes = $derived(lastDays(dayKey(new Date()), 7).reduce((n, d) => n + (app.activity[d]?.focus ?? 0), 0));
  const more = $derived([
    { href: '#/session', icon: 'play', name: t('session.title'), about: t('practice.session') },
    { href: '#/my-cards', icon: 'cards', name: t('mycards.title'), about: t('practice.cards') },
    { href: '#/drills', icon: 'exercise', name: t('drills.title'), about: t('practice.drills') },
    { href: '#/calc', icon: 'calc', name: t('calc.title'), about: t('practice.calc') },
    { href: '#/formulas', icon: 'formula', name: t('formulas.title'), about: t('practice.formulas') },
    { href: '#/focus', icon: 'timer', name: t('focus.title'), about: focusMinutes > 0 ? t('practice.focusWeek', { n: focusMinutes }) : t('practice.focus') }
  ]);

  // The next seven days, with the learner's own cards.
  const ahead = $derived(
    reviewsAhead([
      ...active.flatMap((course) => Object.values(app.mastery[course.id]?.cards ?? {}).filter((card) => indexes.get(course.id)?.has(card.questionId))),
      ...own.cards.map((card) => card.review)
    ])
  );
  const busiest = $derived(Math.max(...ahead.map((d) => d.count)));

  function dayName(day: string, index: number): string {
    if (index === 0) return t('review.aheadToday');
    return new Date(`${day}T12:00:00`).toLocaleDateString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB', { weekday: 'short' });
  }

  const slipping = $derived(slippingSkills(active, app.mastery, (courseId, qid) => indexes.get(courseId)?.has(qid) === true));

  // One rewrite prompt per course, since the reply is imported into one course.
  const slippingCourses = $derived([...new Set(slipping.map((item) => item.courseId))]);
  let promptCopied = $state<{ courseId: string; ok: boolean; text: string } | null>(null);

  async function copySlipping(courseId: string) {
    const course = getCourse(courseId);
    if (!course) return;
    const ids = slipping.filter((item) => item.courseId === courseId).flatMap((item) => item.questionIds);
    const prompt = slippingPrompt(course, slippingQuestions(course, app.mastery[courseId], ids));
    promptCopied = { courseId, ok: await copyText(prompt), text: prompt };
  }

  function selectAll(node: HTMLTextAreaElement) {
    node.focus();
    node.select();
  }

  function lessonName(courseId: string, skillId: string): string {
    const course = getCourse(courseId);
    return course ? skillTitle(course, skillId) : skillId;
  }

  // Questions answered right on enough separate days, over every course.
  const locked = $derived(
    app.courses.reduce(
      (sum, course) => {
        const s = sticking(app.mastery[course.id]);
        return { stuck: sum.stuck + s.stuck, started: sum.started + s.started };
      },
      { stuck: 0, started: 0 }
    )
  );

  function startMistakes(entries: MistakeEntry[]) {
    session = [...entries];
    mode = 'mistakes';
    window.scrollTo({ top: 0 });
  }

  function startDue(cards: DueCard[]) {
    const byCourse = new Map<string, Question[]>();
    for (const card of cards) {
      const question = indexes.get(card.courseId)?.get(card.questionId)?.question;
      if (!question) continue;
      const list = byCourse.get(card.courseId) ?? [];
      list.push(question);
      byCourse.set(card.courseId, list);
    }
    dueSession = [...byCourse.entries()].map(([courseId, questions]) => ({ courseId, questions }));
    mode = 'due';
    window.scrollTo({ top: 0 });
  }

  function stop() {
    mode = 'list';
    session = [];
    dueSession = [];
  }

  function courseName(id: string): string {
    const course = getCourse(id);
    return course ? displayTitle(course) : id;
  }

  function dueBlock(courseId: string, questions: Question[]): Block {
    return { id: 'review-due-' + courseId, type: 'quiz', questions };
  }

  // Mistakes from different lessons and tests are practised together, so the set has its own id
  // instead of borrowing the first mistake's. Each question still counts for the skill it belongs to,
  // and like any practice it never costs a skill a tier.
  function mistakeCtx(entries: MistakeEntry[]): BlockContext | undefined {
    const first = entries[0];
    if (!first) return undefined;
    return studyContext(first.courseId, { lessonId: 'review', itemKind: 'lesson', moduleId: null }, { onSetContinue: stop, freshRun: true, inTest: false });
  }

  function dueCtx(courseId: string): BlockContext {
    return studyContext(courseId, { lessonId: 'review', itemKind: 'lesson', moduleId: null }, { onSetContinue: stop, freshRun: true, inTest: false });
  }

  /** The prompt as plain text for the list (puzzle prompts start with bold Markdown). */
  function plainPrompt(text: string): string {
    return text.replace(/[*_`#>]+/g, '').replace(/\s+/g, ' ').trim();
  }
</script>

<section class="cf-review-page">
  {#if mode === 'due'}
    <div class="cf-section-head">
      <h1>{t('review.todayTitle')}</h1>
      <button type="button" class="cf-btn cf-btn-secondary" onclick={stop}>{t('review.back')}</button>
    </div>
    <p class="cf-muted">{t('review.todayHint')}</p>
    {#each dueSession as group (group.courseId)}
      {@const Renderer = getBlockRenderer('quiz')}
      <section class="cf-review-group">
        <h2>{courseName(group.courseId)}</h2>
        {#if Renderer}<Renderer block={dueBlock(group.courseId, group.questions)} ctx={dueCtx(group.courseId)} />{/if}
      </section>
    {/each}
    <div class="cf-actions">
      <button type="button" class="cf-btn cf-btn-primary" onclick={stop}>{t('review.done')}</button>
    </div>
  {:else if mode === 'mistakes'}
    <div class="cf-section-head">
      <h1>{t('review.title')}</h1>
      <button type="button" class="cf-btn cf-btn-secondary" onclick={stop}>{t('review.back')}</button>
    </div>
    <p class="cf-muted">{t('review.hint')}</p>

    {#each practiceGroups as group (group.courseId)}
      {@const Renderer = getBlockRenderer('quiz')}
      {@const ctx = mistakeCtx(group.entries)}
      <section class="cf-review-group">
        <h2>{courseName(group.courseId)}</h2>
        {#if Renderer && ctx}
          <Renderer block={mistakesToBlock(group.entries, 'mistake-practice-' + group.courseId)} {ctx} />
        {/if}
      </section>
    {/each}

    <div class="cf-actions">
      <button type="button" class="cf-btn cf-btn-primary" onclick={stop}>{t('review.done')}</button>
    </div>
  {:else}
    <div class="cf-section-head"><h1>{t('review.pageTitle')}</h1></div>

    <section class="cf-card cf-today-review" aria-labelledby="today-review-title">
      <div>
        <h2 id="today-review-title">{t('review.todayTitle')}</h2>
        {#if queue.cards.length > 0}
          <p>{queue.cards.length === 1 ? t('review.dueOne') : t('review.dueMany', { n: queue.cards.length })}</p>
        {:else if queue.waiting > 0}
          <p>{t('review.limitReached', { n: queue.limit })}</p>
        {:else if ownReady > 0}
          <p>{ownLine}</p>
          <p class="cf-muted cf-small">{t('review.noQuestions')}</p>
        {:else}
          <p>{t('review.nothingDue')}</p>
        {/if}
        <p class="cf-muted cf-small">
          {t('review.doneToday', { done: queue.done, limit: queue.limit })}
          {#if queue.waiting > 0}<span> {t('review.waiting', { n: queue.waiting })}</span>{/if}
          {#if queue.buried > 0}<span> {t(queue.buried === 1 ? 'review.buriedOne' : 'review.buried', { n: queue.buried })}</span>{/if}
        </p>
        {#if locked.started > 0}
          <div class="cf-locked" data-testid="review-locked">
            <p class="cf-small"><strong>{t('srs.locked', { n: locked.stuck, m: locked.started })}</strong></p>
            <span class="cf-locked-track" aria-hidden="true"><span style={`width: ${(locked.stuck / locked.started) * 100}%`}></span></span>
            <p class="cf-muted cf-small">{t('srs.lockedHint', { days: STICK_DAYS })}</p>
          </div>
        {/if}
      </div>
      {#if queue.cards.length > 0}
        <button type="button" class="cf-btn cf-btn-primary" onclick={() => startDue(queue.cards)}>{t('review.startToday')}</button>
      {:else if ownReady > 0}
        <a class="cf-btn cf-btn-primary" href="#/my-cards/study">{t('mycards.reviewGo')}</a>
      {:else if app.courses.length === 0}
        <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'import' })}>{t('home.import')}</button>
      {/if}
    </section>

    {#if ownReady > 0 && (queue.cards.length > 0 || queue.waiting > 0)}
      <p class="cf-review-own">
        <span>{ownLine}</span>
        <a class="cf-btn cf-btn-secondary cf-btn-small" href="#/my-cards/study">{t('mycards.reviewGo')}</a>
      </p>
    {/if}

    {#if weak.length > 0}
      <section class="cf-weak" aria-labelledby="weak-title">
        <h2 id="weak-title">{t('practice.weak')}</h2>
        <ul>
          {#each weak as x (x.courseId + x.skillId)}
            <li>
              <a href="#/exercise/{encodeURIComponent(x.courseId)}/{encodeURIComponent(x.skillId)}">
                <MasteryIcon tier={x.tier} size={24} />
                <span><strong>{x.title}</strong><span class="cf-muted cf-small">{courseName(x.courseId)}</span></span>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if busiest > 0}
      <section class="cf-due-week" aria-labelledby="ahead-title">
        <h2 id="ahead-title">{t('review.ahead')}</h2>
        <ol>
          {#each ahead as d, i (d.day)}
            <li>
              <span class="cf-due-week-count">{d.count}</span>
              <span class="cf-due-week-bar" aria-hidden="true"><span style:height={(d.count / busiest) * 100 + '%'}></span></span>
              <span class="cf-muted cf-small">{dayName(d.day, i)}</span>
            </li>
          {/each}
        </ol>
        <p class="cf-muted cf-small">{t('review.aheadHint')}</p>
      </section>
    {/if}

    {#if slipping.length > 0}
      <section class="cf-slipping" aria-labelledby="slipping-title">
        <h2 id="slipping-title">{t('review.slipping')}</h2>
        <p class="cf-muted">{t('review.slippingHint')}</p>
        <ul class="cf-slipping-list">
          {#each slipping.slice(0, 5) as item (item.courseId + '|' + item.skillId)}
            <li>
              <span class="cf-slipping-name">
                <strong>{lessonName(item.courseId, item.skillId)}</strong>
                <span class="cf-muted cf-small">{courseName(item.courseId)} · {item.questionIds.length === 1 ? t('review.slippingOne') : t('review.slippingMany', { n: item.questionIds.length })}</span>
              </span>
              <button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={() => navigate({ name: 'player', courseId: item.courseId, lessonId: item.skillId })}>{t('review.reread')}</button>
            </li>
          {/each}
        </ul>
        <div class="cf-slipping-rewrite">
          <p class="cf-muted cf-small">{t('review.slippingPromptHint')}</p>
          <div class="cf-actions">
            {#each slippingCourses as courseId (courseId)}
              <button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={() => copySlipping(courseId)}>
                {slippingCourses.length === 1 ? t('review.slippingPrompt') : t('review.slippingPromptFor', { course: courseName(courseId) })}
              </button>
            {/each}
            <button type="button" class="cf-link" onclick={() => navigate({ name: 'import' })}>{t('create.toImport')}</button>
          </div>
          {#if promptCopied}
            <p class="cf-small" role="status">{promptCopied.ok ? t('review.slippingCopied') : t('review.slippingCopyFailed')}</p>
            {#if !promptCopied.ok}
              <textarea class="cf-copy-fallback" readonly rows="8" use:selectAll aria-label={t('review.slippingPrompt')}>{promptCopied.text}</textarea>
            {/if}
          {/if}
        </div>
      </section>
    {/if}

    <div class="cf-section-head">
      <div>
        <h2>{t('review.title')}</h2>
        {#if total > 0}
          <p class="cf-muted">{total === 1 ? t('review.count', { n: total }) : t('review.countPlural', { n: total })}</p>
        {/if}
      </div>
      {#if total > 0}
        <button type="button" class="cf-btn cf-btn-secondary" onclick={() => startMistakes(mistakes)}>{t('review.practise')}</button>
      {/if}
    </div>

    {#if total === 0}
      <p><span>{t('review.empty')}</span> <span class="cf-muted">{t('review.emptyHint')}</span></p>
    {:else}
      <p class="cf-muted">{t('review.hint')}</p>
      {#each groups as group (group.courseId)}
        <section class="cf-review-group">
          <header>
            <h3>{courseName(group.courseId)}</h3>
            <span class="cf-muted cf-small">{t('review.groupCount', { n: group.entries.length })}</span>
            <button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={() => startMistakes(group.entries)}>{t('review.practiseCourse')}</button>
          </header>
          <ol class="cf-review-list">
            {#each group.entries as entry (entry.question.id)}
              <li>{plainPrompt(entry.prompt)}{#if entry.question.kind === 'chess'} <span class="cf-muted cf-small">{t('review.chessPuzzle')}</span>{/if}</li>
            {/each}
          </ol>
        </section>
      {/each}
    {/if}

    <section class="cf-more-practice" aria-labelledby="more-practice">
      <h2 id="more-practice">{t('practice.more')}</h2>
      <ul>
        {#each more as x (x.href)}<li><a href={x.href}><NavIcon name={x.icon} size={24} /><span><strong>{x.name}</strong><span class="cf-muted cf-small">{x.about}</span></span></a></li>{/each}
      </ul>
    </section>
  {/if}
</section>
