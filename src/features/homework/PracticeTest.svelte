<script lang="ts">
  // A practice test on the topics of a school test: against the clock, marked at the end, and the
  // plan follows what came out of it.
  import { untrack } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { grades, loadMarks } from '../../core/gradesStore.svelte.ts';
  import { changeTasks, homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { cardMarkdown } from '../../core/ownCards.ts';
  import { gradeOwnCard, loadOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { applyPaper, buildPaper, isSelfMarked, knownBy, markPaper, PAPER_SIZES, paperMinutes, percentOf, scoreIn, sourcesFor, type PaperItem, type Source } from '../../core/practiceTest.ts';
  import { activeCourses, app, courseSettings, getCourse, navigate } from '../../core/state.svelte.ts';
  import { studyContext } from '../../core/studyContext.ts';
  import { subjectKey } from '../../core/subjects.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import type { BlockContext, Paper, Question, Topic } from '../../core/types.ts';
  import { renderMarkdown } from '../../core/markdown.ts';
  import { getBlockRenderer } from '../../blocks/registry.ts';
  import { materialFor, taskName, topicsOf, whenText } from '../../ui/homework/plan.ts';
  import { newCourseFor } from '../../ui/homework/newCourse.ts';
  import { loadSubjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import SourceLinks from '../../ui/homework/SourceLinks.svelte';
  import { t } from '../../i18n/i18n.ts';
  import { cardGrade, firstGuess, questionOf } from './paper.ts';

  let { id }: { id: string } = $props();

  let ready = $state(false);
  let blocked = $state(false);
  void loadSubjectNotes().catch(() => {});
  void Promise.all([loadTasks(), loadOwnCards().catch(() => {}), loadMarks().catch(() => {})])
    .catch(() => (blocked = true))
    .finally(() => (ready = true));

  const lang = $derived(app.settings.questionLanguage);
  const task = $derived(homework.tasks.find((x) => x.id === id && x.kind === 'test'));
  const listed = $derived(task ? topicsOf(task) : []);
  const found = $derived(listed.map((topic) => ({ topic, sources: sourcesFor(topic, task?.subject ?? '', { courses: activeCourses(), cards: own.cards }) })));
  const count = (sources: readonly Source[]) => sources.reduce((n, s) => n + (s.kind === 'lesson' ? s.questions.length : s.kind === 'cards' ? s.cards.length : 3), 0);
  const most = $derived(found.reduce((n, f) => n + Math.max(1, count(f.sources)), 0));
  const sizes = $derived(PAPER_SIZES.filter((n, i) => i === 0 || PAPER_SIZES[i - 1]! < most));

  let left = $state<string[]>([]);
  let size = $state<number>(PAPER_SIZES[1]);
  let seed = $state(Math.floor(Math.random() * 2 ** 31));
  const chosen = $derived(found.filter((f) => !left.includes(f.topic.id)));
  const draft = $derived(buildPaper(chosen, Math.min(size, sizes.at(-1)!), seed));

  // From the start on nothing that changes elsewhere may swap a question.
  interface Run {
    items: PaperItem[];
    questions: Question[];
    topics: Topic[];
    sources: Map<string, readonly Source[]>;
    ctx: BlockContext;
  }
  let run = $state.raw<Run | null>(null);
  let step = $state<'intro' | 'run' | 'mark' | 'done'>('intro');
  let given = $state<Record<string, string>>({});
  let scores = $state<Record<string, number>>({});
  let paper = $state.raw<Paper | null>(null);
  let failed = $state(false);

  const flawless = $derived(run?.items.every((x) => isSelfMarked(x) || scores[x.id] === 1) ?? false);
  const toMark = $derived(run?.items.filter((x) => isSelfMarked(x) && given[x.id]?.trim()) ?? []);
  const open = $derived(toMark.filter((x) => scores[x.id] === undefined).length);

  function start() {
    const items = draft;
    const topics = $state.snapshot(listed) as Topic[];
    const nameOf = (topic: string) => topics.find((x) => x.id === topic)?.name ?? '';
    given = {};
    scores = {};
    paper = null;
    run = {
      items,
      topics,
      sources: new Map(found.map((f) => [f.topic.id, f.sources])),
      questions: items.map((x) => questionOf(x, nameOf(x.topicId), lang)),
      ctx: contextFor(items, nameOf, Date.now() + paperMinutes(items) * 60_000)
    };
    step = 'run';
    window.scrollTo({ top: 0 });
  }

  /** Each answer goes to the course its question is from, so mastery and review know about it. */
  function contextFor(items: PaperItem[], nameOf: (topic: string) => string, end: number): BlockContext {
    const byId = new Map(items.map((x) => [x.id, x]));
    const item = { lessonId: 'exam', itemKind: 'test', moduleId: null } as const;
    const options = { inTest: true, freshRun: true, examDeadline: end };
    const homes = new Map<string, BlockContext>();
    const home = (qid: string) => {
      const x = byId.get(qid);
      if (x?.from !== 'course') return null;
      if (!homes.has(x.courseId)) homes.set(x.courseId, studyContext(x.courseId, item, options));
      return { ctx: homes.get(x.courseId)!, qid: x.question.id };
    };
    return {
      ...studyContext('', item, options),
      questionLanguage: lang,
      celebrations: false,
      markedOutside: new Set(items.filter(isSelfMarked).map((x) => x.id)),
      getAnswer: () => undefined,
      recordAnswer: (qid, record) => {
        const x = byId.get(qid);
        if (x && isSelfMarked(x)) given[qid] = String((record.given as { text?: unknown } | null)?.text ?? '');
        else scores[qid] = record.correct ? 1 : 0;
        const to = home(qid);
        to?.ctx.recordAnswer(to.qid, record);
      },
      recordMasteryAttempt: (attempt) => {
        const to = home(attempt.questionId);
        to?.ctx.recordMasteryAttempt({ ...attempt, questionId: to.qid });
      },
      skillIdFor: (qid) => byId.get(qid)?.topicId ?? '',
      skillTitleFor: nameOf,
      getSkillMastery: () => undefined,
      getSkillPoints: () => 0,
      getModuleMasteryPercent: () => null,
      reportQuestion: undefined,
      isReported: undefined,
      editableQuestion: () => null,
      onSetContinue: back,
      onExamDone: handedIn
    };
  }

  function handedIn() {
    for (const x of run?.items ?? []) {
      if (!isSelfMarked(x)) continue;
      const guess = firstGuess(x, given[x.id] ?? '');
      if (guess !== undefined) scores[x.id] = guess;
    }
    if (toMark.length > 0) step = 'mark';
    else void finish();
    window.scrollTo({ top: 0 });
  }

  async function finish() {
    if (!run) return;
    const now = run;
    const result = markPaper(now.items, $state.snapshot(scores));
    paper = result;
    step = 'done';
    window.scrollTo({ top: 0 });
    try {
      await changeTasks((all) => applyPaper(all, id, result, now.topics));
      // The cards that were asked count as studied.
      for (const x of now.items) if (x.from === 'card' && given[x.id]?.trim()) await gradeOwnCard(x.card.id, cardGrade(scores[x.id] ?? 0), app.settings.desiredRetention);
    } catch {
      failed = true;
    }
  }

  function back() {
    navigate({ name: 'homework', plan: id });
    window.scrollTo({ top: 0 });
  }

  function again() {
    seed = Math.floor(Math.random() * 2 ** 31);
    step = 'intro';
    run = null;
    window.scrollTo({ top: 0 });
  }

  // The mark is written the way the subject is marked.
  const scale = $derived(grades.marks.filter((m) => subjectKey(m.subject) === subjectKey(task?.subject ?? '')).at(-1)?.scale ?? 'marks');
  const percent = $derived(paper ? percentOf(paper) : 0);
  const before = $derived(paper ? (task?.papers ?? []).filter((p) => p.at < paper!.at).at(-1) : undefined);
  const points = (n: number) => n.toLocaleString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB');
  const today = $derived(dayKey(new Date(clock.now)));
  const rows = $derived.by(() => {
    if (!paper || !run) return [];
    const now = run;
    return paper.parts
      .map((part) => {
        const topic = now.topics.find((x) => x.id === part.topic)!;
        return { topic, part, percent: percentOf(part), known: knownBy(topic.known, part), sources: now.sources.get(topic.id) ?? [] };
      })
      .sort((a, b) => a.percent - b.percent);
  });

  const Quiz = getBlockRenderer('quiz');
</script>

<section class="stack cf-homework cf-paper">
  <p class="cf-testplan-back"><a href="#/homework/plan/{encodeURIComponent(id)}">{t('testplan.back')}</a></p>
  {#if blocked}
    <p role="alert">{t('homework.blocked')}</p>
  {:else if !ready}
    <p role="status">{t('app.loading')}</p>
  {:else if !task || (task.study && step === 'intro')}
    <h1>{t('testplan.gone')}</h1>
    <p>{t('testplan.goneText')}</p>
  {:else if step === 'intro'}
    <div class="page-head"><div class="page-title-group">
      <h1>{t('paper.title')}</h1>
      <p class="muted page-intro">{taskName(task)}<br />{whenText(task.due, today)}</p>
    </div></div>
    {#if listed.length === 0}
      <p>{t('topics.off')}</p>
    {:else}
      <p>{t('paper.intro')}</p>
      <fieldset class="cf-paper-topics">
        <legend>{t('paper.topics')}</legend>
        {#each found as { topic, sources } (topic.id)}
          <div data-testid="paper-topic">
            <label class="cf-choice"><input type="checkbox" checked={!left.includes(topic.id)} onchange={(e) => (left = e.currentTarget.checked ? left.filter((x) => x !== topic.id) : [...left, topic.id])} /><span>{topic.name}</span></label>
            {#if sources.length === 0}<p class="cf-muted cf-small">{t('paper.nothing')} <button type="button" class="cf-link" aria-label={t('paper.makeCourseFor', { topic: topic.name })} onclick={() => newCourseFor(task, topic.name)}>{t('paper.makeCourse')}</button></p>{:else}<p class="cf-small"><SourceLinks {sources} max={3} /></p>{/if}
          </div>
        {/each}
      </fieldset>
      {#if chosen.length > 0}
        {#if sizes.length > 1}
          <fieldset class="cf-exam-size">
            <legend>{t('exam.length')}</legend>
            {#each sizes as n (n)}<label class="cf-choice"><input type="radio" name="paper-size" value={n} checked={Math.min(size, sizes.at(-1)!) === n} onchange={() => (size = n)} />{t('paper.size', { n })}</label>{/each}
          </fieldset>
        {/if}
        <p>{t(draft.length === 1 ? 'paper.lengthOne' : 'paper.length', { n: draft.length, minutes: paperMinutes(draft) })}</p>
        <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={start}>{t('paper.start')}</button></div>
      {/if}
    {/if}
  {:else if run}
    <h1 class:sr-only={step === 'run'}>{t(step === 'mark' ? 'paper.markTitle' : step === 'done' ? 'paper.result' : 'paper.title')}</h1>

    {#if step === 'mark'}
      <p>{t('paper.markIntro')}</p>
      <ol class="cf-paper-mark">
        {#each toMark as x, i (x.id)}
          <li data-testid="self-mark">
            <div class="prose">{@html renderMarkdown(run.questions.find((q) => q.id === x.id)?.prompt ?? '')}</div>
            <p class="cf-paper-given"><span class="cf-muted cf-small">{t('quiz.yourAnswer')}</span><span>{given[x.id]}</span></p>
            {#if x.from === 'card'}<div class="cf-paper-back"><span class="cf-muted cf-small">{t('paper.cardSays')}</span><div class="prose">{@html renderMarkdown(cardMarkdown(x.card.back))}</div></div>
            {:else}
              {@const topic = run.topics.find((y) => y.id === x.topicId)}
              {@const files = topic ? materialFor(task.subject, topic.name) : []}
              <p class="cf-muted cf-small">{t('paper.compare')}{#each files as m (m.link)}{' '}<a href={m.link} target="_blank" rel="noreferrer">{m.name}</a>{/each}</p>
            {/if}
            <div class="cf-segmented" role="group" aria-label={t('paper.howRight', { n: i + 1 })}>
              {#each [0, 0.5, 1] as const as n (n)}<button type="button" aria-pressed={scores[x.id] === n} onclick={() => (scores[x.id] = n)}>{t(`paper.score.${n * 2}`)}</button>{/each}
            </div>
          </li>
        {/each}
      </ol>
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" disabled={open > 0} onclick={() => void finish()}>{t('paper.show')}</button>{#if open > 0}<span class="cf-muted">{t(open === 1 ? 'paper.openOne' : 'paper.open', { n: open })}</span>{/if}</div>
    {:else if step === 'done' && paper}
      <div class="cf-paper-score" data-testid="paper-score">
        <strong>{scale === 'percent' ? `${percent}%` : scoreIn(scale, percent)}</strong>
        <p>
          <span>{t(scale === 'marks' ? 'paper.asMark' : scale === 'points' ? 'paper.asPoints' : 'paper.asPercent', { percent, right: points(paper.right), total: paper.total })}</span>
          {#if before}<span class="cf-muted">{t('paper.before', { percent: percentOf(before) })}</span>{/if}
        </p>
      </div>
      {#if failed}<p role="alert">{t('homework.blocked')}</p>{/if}
      <h2>{t('paper.byTopic')}</h2>
      <ul class="cf-paper-parts">
        {#each rows as row (row.topic.id)}
          <li data-testid="paper-part">
            <div class="cf-paper-part-head"><strong>{row.topic.name}</strong><span>{t('testplan.score', { right: points(row.part.right), total: row.part.total })}</span></div>
            <span class="cf-progress cf-progress-wide" aria-hidden="true"><span style:width={row.percent + '%'}></span></span>
            {#if row.known !== row.topic.known}<p class="cf-small">{t(row.known > row.topic.known ? 'paper.less' : 'paper.more', { before: t(`topics.known.${row.topic.known}`), now: t(`topics.known.${row.known}`) })}</p>{/if}
            {#if row.percent < 80 && row.sources.length > 0}<p class="cf-small">{t('paper.lookAt')} <SourceLinks sources={row.sources} max={3} /></p>{/if}
          </li>
        {/each}
      </ul>
      <div class="cf-actions">
        <button type="button" class="cf-btn cf-btn-primary" onclick={back}>{t('paper.toPlan')}</button>
        <button type="button" class="cf-btn cf-btn-secondary" onclick={again}>{t('paper.again')}</button>
      </div>
    {/if}

    <!-- It keeps the answers, so it stays for the list of mistakes under the result. -->
    <div hidden={step === 'mark' || (step === 'done' && flawless)}>
      {#if Quiz}<Quiz block={{ id: 'practice', type: 'quiz', questions: run.questions }} ctx={run.ctx} />{/if}
    </div>
  {/if}
</section>
