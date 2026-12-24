<script lang="ts">
  // What could come up in a test: found by the app, with its reasons, for the learner to pick from and add to.
  import { dayKey } from '../../core/activity.ts';
  import { alike, pastedTopics, type Clue, type ScopeTopic } from '../../core/examScope.ts';
  import { loadMarks } from '../../core/gradesStore.svelte.ts';
  import { pickTopics } from '../../core/homework.ts';
  import { changeTasks, homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { dated } from '../../core/listRecords.ts';
  import { pageText } from '../../core/pages.ts';
  import { loadPages, notePages } from '../../core/pagesStore.svelte.ts';
  import { fileKey, sheetMaterial } from '../../core/sheets.ts';
  import { loadSheets, sheets } from '../../core/sheetsStore.svelte.ts';
  import { navigate, showToast, stillHere } from '../../core/state.svelte.ts';
  import { loadSubjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import type { Topic } from '../../core/types.ts';
  import { dateText } from '../../ui/homework/days.ts';
  import { newCourseFor } from '../../ui/homework/newCourse.ts';
  import { subjectHard, taskName, topicsOf, whenText } from '../../ui/homework/plan.ts';
  import { isSkipped, scopeOf } from '../../ui/homework/scope.ts';
  import Sheets from '../../ui/sheets/Sheets.svelte';
  import { t } from '../../i18n/i18n.ts';

  /** More than this is hard to paste into a chat on a phone. */
  const MATERIAL = 60_000;

  let { id }: { id: string } = $props();
  let blocked = $state(false);
  let ready = $state(false);
  // The ticks depend on all of it, so nothing shows before everything was read.
  void Promise.all([loadTasks(), loadPages().catch(() => {}), loadSheets().catch(() => {}), loadSubjectNotes().catch(() => {}), loadMarks().catch(() => {})]).then(() => (ready = true), () => (blocked = true));

  const today = $derived(dayKey(new Date(clock.now)));
  const task = $derived(homework.tasks.find((x) => x.id === id && x.kind === 'test'));
  const scope = $derived(task && ready ? scopeOf(task) : null);

  type Group = 'mine' | 'said' | 'likely' | 'maybe' | 'before' | 'not';
  interface Row { name: string; group: Group; clues: Clue[]; on: boolean; fresh: boolean; later?: boolean }
  /** What the learner ticked or unticked here, by name. */
  let choice = $state<Record<string, boolean>>({});
  let mine = $state<string[]>([]);
  let typed = $state('');

  const groupOf = (x: ScopeTopic): Group => (x.not ? 'not' : x.before ? 'before' : x.sure);
  const rows = $derived.by((): Row[] => {
    if (!task || !scope) return [];
    const planned = (task.topics ?? []).map((x) => x.name);
    const taken = new Set<string>();
    const out = scope.topics.map((x): Row => {
      const own = planned.find((p) => !taken.has(p) && alike(p, x.name));
      if (own) taken.add(own);
      const name = own ?? x.name;
      const wanted = own !== undefined || (!isSkipped(task, x.name) && !x.before && !x.not && x.sure !== 'maybe');
      return { name, group: groupOf(x), clues: x.clues, later: x.later, on: choice[name] ?? wanted, fresh: !!task.topics && !own && !x.before && !x.not && !isSkipped(task, x.name) };
    });
    const others = [...planned.filter((p) => !taken.has(p)), ...mine].filter((name, i, all) => all.indexOf(name) === i && !out.some((r) => r.name === name));
    return [...others.map((name): Row => ({ name, group: 'mine', clues: [], on: choice[name] ?? true, fresh: false })), ...out];
  });
  const groups = $derived((['mine', 'said', 'likely', 'maybe', 'before', 'not'] as const).map((group) => ({ group, rows: rows.filter((r) => r.group === group) })).filter((g) => g.rows.length > 0));
  const picked = $derived(rows.filter((r) => r.on));
  const worksheets = $derived(scope ? sheets.list.filter((s) => scope.sheets.includes(s.id)) : []);
  const files = $derived([...new Map(picked.flatMap((r) => r.clues).filter((c) => c.from === 'room' && c.link).map((c) => [c.link!, c])).values()].slice(0, 15));
  const unread = $derived(files.filter((f) => !worksheets.some((s) => fileKey(s.name) === fileKey(f.text))));

  /** "Course room (3), Note" */
  function reasons(clues: Clue[]): string {
    const n = new Map<Clue['from'], number>();
    for (const c of clues) n.set(c.from, (n.get(c.from) ?? 0) + 1);
    return [...n].map(([from, k]) => t(`scope.from.${from}`) + (k > 1 ? ` (${k})` : '')).join(', ');
  }

  function add(event: SubmitEvent) {
    event.preventDefault();
    for (const name of pastedTopics(typed)) {
      const there = rows.find((r) => alike(r.name, name));
      if (there) choice[there.name] = true;
      else mine.push(name);
    }
    typed = '';
  }

  async function save(): Promise<void> {
    if (!task) return;
    const known = topicsOf(task);
    const topics = picked.map((r): Topic => known.find((x) => x.name.toLocaleLowerCase() === r.name.toLocaleLowerCase()) ?? { id: dated(new Date()).id, name: r.name.slice(0, 120), hard: subjectHard(task.subject), known: 0 });
    // Only what was found can come back by itself.
    const skipped = rows.filter((r) => !r.on && r.group !== 'mine').map((r) => r.name);
    await changeTasks((all) => pickTopics(all, task.id, $state.snapshot(topics) as Topic[], skipped));
  }
  async function learn() {
    const here = stillHere();
    await save();
    showToast(t('scope.saved'));
    if (here()) navigate({ name: 'homework', plan: id });
  }
  async function makeCourse() {
    if (!task) return;
    const names = picked.map((r) => r.name);
    const written = notePages.pages.filter((p) => p.test === id || picked.some((r) => r.clues.some((c) => c.from === 'page' && c.link?.endsWith(`/${encodeURIComponent(p.id)}`))));
    const own = written.map((p) => ({ name: p.title.trim() || p.subject, text: pageText(p) }));
    const { text: material, cut } = sheetMaterial([...worksheets, ...own], MATERIAL);
    if (cut) showToast(t('sheets.cut'));
    const here = stillHere();
    await save();
    if (!here()) return;
    const about = picked.flatMap((r) => r.clues.filter((c) => c.from === 'note' || c.from === 'homework' || c.from === 'lesson').map((c) => c.text));
    newCourseFor(task, `${task.subject || task.text}: ${names.join(', ')}`, {
      context: [t('scope.eachUnit', { topics: names.join(', ') }), ...(about.length > 0 ? [t('scope.inClass', { items: [...new Set(about)].slice(0, 12).join('; ') })] : []), ...(unread.length > 0 ? [t('testplan.roomHas', { items: unread.map((f) => f.text).join(', ') })] : [])].join('\n'),
      // A few lines are no material to build a course on: it would be limited to them.
      ...(material.length > 600 ? { sourceMode: 'pasted' as const, material } : {})
    });
  }
</script>

<section class="stack cf-homework cf-finds">
  <p class="cf-testplan-back"><a href="#/homework/plan/{encodeURIComponent(id)}">{t('testplan.open')}</a></p>
  {#if blocked}
    <p role="alert">{t('homework.blocked')}</p>
  {:else if ready && !task}
    <h1>{t('testplan.gone')}</h1>
    <p>{t('testplan.goneText')}</p>
  {:else if task && scope}
    <div class="page-head">
      <div class="page-title-group">
        <h1>{t('scope.title')}</h1>
        <p class="muted page-intro">{taskName(task)}{#if task.due >= today}, {whenText(task.due, today)}{/if}, {dateText(task.due)}</p>
      </div>
    </div>

    {#if scope.topics.length > 0}
      <p>{t('scope.guess')}</p>
      <p class="cf-muted cf-small">{#if scope.read.length > 0}{t('scope.read', { list: scope.read.map((x) => t(`scope.read.${x.from}${x.n === 1 ? 'One' : ''}`, { n: x.n })).join(', ') })}{/if}{#if scope.last}{' '}{t('scope.since', { day: dateText(scope.last.day) })}{/if}</p>
    {:else}
      <p><strong>{t('scope.none')}</strong> {t('scope.noneHint')} <a href="#/school">{t('scope.apps')}</a></p>
    {/if}

    <Sheets {task} list={worksheets} room={files} />

    {#each groups as g (g.group)}
      <section class="cf-homework-day" aria-labelledby="scope-{g.group}">
        <h2 id="scope-{g.group}">{t(`scope.group.${g.group}`)}</h2>
        {#if g.group === 'maybe'}<p class="cf-muted cf-small">{t('scope.hint.maybe')}</p>{/if}
        <ul class="cf-finds-list">
          {#each g.rows as r (r.name)}
            <li data-testid="scope-topic">
              <label class="check"><input type="checkbox" checked={r.on} onchange={(e) => (choice[r.name] = e.currentTarget.checked)} /><span><strong>{r.name}</strong>{#if r.fresh}{' '}<span class="cf-finds-new">{t('scope.new')}</span>{/if}</span></label>
              {#if r.clues.length > 0}
                <details>
                  <summary aria-label={t('scope.why', { topic: r.name })}>{reasons(r.clues)}{#if r.later && g.group === 'likely'}, {t('scope.later')}{/if}</summary>
                  <ul>
                    {#each r.clues.slice(0, 12) as c (c.from + c.text + (c.link ?? ''))}
                      <li><span class="cf-muted cf-small">{t(`scope.from.${c.from}`)}{#if c.day}, {dateText(c.day)}{/if}</span>
                        {#if c.link?.startsWith('#')}<a href={c.link}>{c.text}</a>{:else if c.link}<a href={c.link} target="_blank" rel="noreferrer">{c.text}</a>{:else}<span>{c.text}</span>{/if}</li>
                    {/each}
                  </ul>
                </details>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}

    <form class="cf-homework-day cf-finds-add" onsubmit={add}>
      <label class="cf-field"><span>{t('scope.add')}</span><textarea rows="3" placeholder={t('scope.addHint')} bind:value={typed}></textarea></label>
      <button type="submit" class="cf-btn cf-btn-secondary" disabled={!typed.trim()}>{t('topics.addDo')}</button>
    </form>

    {#if picked.length > 0}
      <div class="cf-homework-day cf-finds-do">
        <button type="button" class="cf-btn cf-btn-primary" onclick={() => void learn()}>{t(picked.length === 1 ? 'scope.saveOne' : 'scope.save', { n: picked.length })}</button>
        <button type="button" class="cf-btn cf-btn-secondary" onclick={() => void makeCourse()}>{t('scope.course')}</button>
        <p class="cf-muted cf-small">{t('scope.courseHint')}</p>
      </div>
    {/if}
  {/if}
</section>
