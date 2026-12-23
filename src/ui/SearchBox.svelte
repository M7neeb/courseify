<script lang="ts">
  // The header search. It looks through this device live: typing lists the matching courses, the
  // app's own pages, drills, games and tests, glossary terms, lessons, notes and own cards. Enter
  // opens the best match (or the Library when nothing matches). No network, no dependency.
  import { activeCourses, app, courseSettings, displayTitle, navigate } from '../core/state.svelte.ts';
  import { loadOwnCards, own } from '../core/ownCardsStore.svelte.ts';
  import { findPlaces, placeName } from '../core/places.ts';
  import { formatHash } from '../core/router.ts';
  import { courseMatches, searchLessons, searchNotes, searchOwnCards, searchSchool, searchSchoolApps, searchTerms, type LessonHit, type SchoolHit, type TermHit } from '../core/search.ts';
  import type { Course } from '../core/types.ts';
  import { courseTags } from '../core/course-utils.ts';
  import { dayKey } from '../core/activity.ts';
  import { calendar, loadEvents } from '../core/eventsStore.svelte.ts';
  import { homework } from '../core/homeworkStore.svelte.ts';
  import { fetchedEvents, fetchedTeachers, schoolCourses, schoolNews } from '../core/schoolStore.svelte.ts';
  import { loadPages, notePages } from '../core/pagesStore.svelte.ts';
  import { searchPages } from '../core/pages.ts';
  import { pageHref } from './notebook/start.ts';
  import { loadSubjectNotes, subjectNotes } from '../core/subjectNotesStore.svelte.ts';
  import { today as clock } from '../core/today.svelte.ts';
  import { dateText, dayName } from './homework/days.ts';
  import { allSubjects, loadSubjects } from './subjects/list.ts';
  import { canPlayBlocky } from './blockyDevice.ts';
  import NavIcon from './NavIcon.svelte';
  import { t } from '../i18n/i18n.ts';

  // Two boxes can be on the page (header and phone menu), so each needs its own field id.
  let { id = 'header-search' }: { id?: string } = $props();

  let query = $state('');
  let open = $state(false);

  function tagsOf(course: Course): string[] {
    return courseTags(course, app.meta[course.id]?.tags);
  }

  const results = $derived.by(() => {
    const trimmed = query.trim();
    if (trimmed === '') return [] as Course[];
    return activeCourses()
      .filter((course) => courseMatches(course, displayTitle(course), tagsOf(course), trimmed))
      .slice(0, 6);
  });

  const lessons = $derived.by(() => {
    if (!open) return [] as LessonHit[];
    return searchLessons(activeCourses(), query, 6);
  });

  const terms = $derived.by(() => {
    if (!open) return [] as TermHit[];
    return searchTerms(activeCourses(), query, 3, (id) => courseSettings(id).explanationLanguage);
  });

  const places = $derived(open ? findPlaces(query, t, app.settings.uiLanguage).filter((p) => p.href !== '#/games/blocky' || canPlayBlocky()) : []);
  const notes = $derived(open ? searchNotes(activeCourses(), app.progress, query) : []);
  const cards = $derived(open ? searchOwnCards(own.cards, query) : []);
  const pages = $derived<SchoolHit[]>(open ? searchPages(notePages.pages, query).slice(0, 4).map((p) => ({ href: pageHref(p), title: p.title.trim() || t('pages.untitled'), sub: p.subject })) : []);
  const today = $derived(dayKey(new Date(clock.now)));
  const school = $derived(open ? searchSchool({ subjects: allSubjects(), tasks: homework.tasks, notes: subjectNotes.notes, events: [...calendar.events, ...fetchedEvents()] }, query, today) : { subjects: [], tasks: [], notes: [], dates: [] });
  const apps = $derived(open ? searchSchoolApps({ lessons: fetchedTeachers(), rooms: schoolCourses(), letters: schoolNews() }, query) : { teachers: [], files: [], letters: [] });
  const nothing = $derived([results, pages, apps.teachers, apps.files, apps.letters, school.subjects, school.tasks, school.notes, school.dates, places, terms, lessons, notes, cards].every((list) => list.length === 0));

  const showList = $derived(open && query.trim() !== '');

  // Also on typing: after Enter the box keeps the cursor with the list closed.
  function openList() {
    open = true;
    // Without storage there are no own cards to find.
    void loadOwnCards().catch(() => {});
    void loadEvents().catch(() => {});
    void loadSubjectNotes().catch(() => {});
    void loadPages().catch(() => {});
    loadSubjects();
  }

  function openHref(href: string) {
    location.hash = href;
    query = '';
    open = false;
  }

  function openHit(hit: SchoolHit) {
    if (!hit.outside) return openHref(hit.href);
    window.open(hit.href, '_blank', 'noreferrer');
    query = '';
    open = false;
  }

  function openTerm(hit: TermHit) {
    navigate(hit.lessonId ? { name: 'player', courseId: hit.courseId, lessonId: hit.lessonId } : { name: 'player', courseId: hit.courseId });
    query = '';
    open = false;
  }

  function courseTitle(courseId: string): string {
    const course = app.courses.find((c) => c.id === courseId);
    return course ? displayTitle(course) : '';
  }

  function openLesson(hit: LessonHit) {
    navigate({ name: 'player', courseId: hit.courseId, lessonId: hit.lessonId });
    query = '';
    open = false;
  }

  function openCourse(course: Course) {
    navigate({ name: 'player', courseId: course.id, lessonId: app.progress[course.id]?.position?.lessonId });
    query = '';
    open = false;
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const first = results[0];
    if (first) openCourse(first);
    else if (school.subjects[0]) openHref(formatHash({ name: 'subjects', key: school.subjects[0].key }));
    else if (places[0]) openHref(places[0].href);
    else if (lessons[0]) openLesson(lessons[0]);
    else navigate({ name: 'library' });
    open = false;
  }
</script>

{#snippet fromSchool(head: string, hits: SchoolHit[])}
  {#if hits.length > 0}
    <li class="kh-results-head" role="presentation">{t(head)}</li>
    {#each hits as hit, i (i)}
      <li>
        <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => openHit(hit)}>
          <span class="kh-result-title">{hit.title}{#if hit.outside}<span class="sr-only">, {t('school.openThere')}</span>{/if}</span>
          <span class="kh-result-sub muted small">{[hit.sub, hit.day ? (hit.day < today ? dateText(hit.day) : dayName(hit.day, today)) : ''].filter(Boolean).join(', ')}</span>
        </button>
      </li>
    {/each}
  {/if}
{/snippet}

<form
  class="kh-search-form"
  role="search"
  onsubmit={submit}
  onfocusout={(e) => {
    // Tabbing from the box to a result keeps the list open.
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) open = false;
  }}
>
  <label class="sr-only" for={id}>{t('shell.search')}</label>
  <span class="kh-search-icon" aria-hidden="true"><NavIcon name="search" size={18} /></span>
  <input
    {id}
    type="search"
    autocomplete="off"
    placeholder={t('shell.searchPlaceholder')}
    bind:value={query}
    onfocus={openList}
    oninput={openList}
  />
  {#if showList}
    <ul class="kh-results">
      {#each results as course (course.id)}
        <li>
          <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => openCourse(course)}>
            <span class="kh-result-title">{displayTitle(course)}</span>
            {#if course.subject}<span class="kh-result-sub muted small">{course.subject}</span>{/if}
          </button>
        </li>
      {/each}
      {#if school.subjects.length > 0}
        <li class="kh-results-head" role="presentation">{t('subjects.title')}</li>
        {#each school.subjects as s (s.key)}
          <li>
            <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => openHref(formatHash({ name: 'subjects', key: s.key }))}>
              <span class="kh-result-title">{s.name}</span>
            </button>
          </li>
        {/each}
      {/if}
      {@render fromSchool('shell.searchTeachers', apps.teachers)}
      {@render fromSchool('shell.searchTasks', school.tasks)}
      {@render fromSchool('rooms.title', apps.files)}
      {@render fromSchool('news.title', apps.letters)}
      {@render fromSchool('pages.title', pages)}
      {@render fromSchool('snotes.title', school.notes)}
      {@render fromSchool('calendar.title', school.dates)}
      {#if places.length > 0}
        <li class="kh-results-head" role="presentation">{t('shell.searchPlaces')}</li>
        {#each places as place (place.href)}
          <li>
            <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => openHref(place.href)}>
              <span class="kh-result-title">{placeName(place, t, app.settings.uiLanguage)}</span>
              {#if place.area}<span class="kh-result-sub muted small">{t(place.area)}</span>{/if}
            </button>
          </li>
        {/each}
      {/if}
      {#if notes.length > 0}
        <li class="kh-results-head" role="presentation">{t('mynotes.title')}</li>
        {#each notes as hit (hit.courseId + '/' + hit.lessonId)}
          <li>
            <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => openLesson(hit)}>
              <span class="kh-result-title">{hit.title}</span>
              <span class="kh-result-sub muted small">{courseTitle(hit.courseId)}</span>
              <span class="kh-result-snippet small">{hit.snippet}</span>
            </button>
          </li>
        {/each}
      {/if}
      {#if cards.length > 0}
        <li class="kh-results-head" role="presentation">{t('mycards.title')}</li>
        {#each cards as hit (hit.id)}
          <li>
            <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => openHref(formatHash({ name: 'mycards', deck: hit.deck }))}>
              <span class="kh-result-title">{hit.front}</span>
              <span class="kh-result-sub muted small">{hit.deck}</span>
            </button>
          </li>
        {/each}
      {/if}
      {#if terms.length > 0}
        <li class="kh-results-head" role="presentation">{t('shell.searchTerms')}</li>
        {#each terms as hit (hit.courseId + '/' + hit.term)}
          <li>
            <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => openTerm(hit)}>
              <span class="kh-result-title">{hit.term}</span>
              <span class="kh-result-snippet small">{hit.definition}</span>
              <span class="kh-result-sub muted small">{courseTitle(hit.courseId)}</span>
            </button>
          </li>
        {/each}
      {/if}
      {#if lessons.length > 0}
        <li class="kh-results-head" role="presentation">{t('shell.searchLessons')}</li>
        {#each lessons as hit (hit.courseId + '/' + hit.lessonId)}
          <li>
            <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => openLesson(hit)}>
              <span class="kh-result-title">{hit.title}</span>
              <span class="kh-result-sub muted small">{courseTitle(hit.courseId)}</span>
              {#if hit.snippet}<span class="kh-result-snippet small">{hit.snippet}</span>{/if}
            </button>
          </li>
        {/each}
      {/if}
      {#if nothing}
        <li class="kh-no-results muted small">{t('shell.searchNothing')}</li>
      {/if}
    </ul>
  {/if}
</form>
