<script lang="ts">
  // The header search. It looks through this device live: typing lists the matching courses, the
  // app's own pages, drills, games and tests, glossary terms, lessons, notes and own cards. Enter
  // opens the best match (or the Library when nothing matches). No network, no dependency.
  import { app, courseSettings, displayTitle, navigate } from '../core/state.svelte.ts';
  import { loadOwnCards, own } from '../core/ownCardsStore.svelte.ts';
  import { findPlaces } from '../core/places.ts';
  import { formatHash } from '../core/router.ts';
  import { courseMatches, searchLessons, searchNotes, searchOwnCards, searchTerms, type LessonHit, type TermHit } from '../core/search.ts';
  import type { Course } from '../core/types.ts';
  import { courseTags } from '../core/course-utils.ts';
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
    return app.courses
      .filter((course) => !app.meta[course.id]?.archived)
      .filter((course) => courseMatches(course, displayTitle(course), tagsOf(course), trimmed))
      .slice(0, 6);
  });

  const lessons = $derived.by(() => {
    if (!open) return [] as LessonHit[];
    return searchLessons(app.courses.filter((course) => !app.meta[course.id]?.archived), query, 6);
  });

  const terms = $derived.by(() => {
    if (!open) return [] as TermHit[];
    return searchTerms(app.courses.filter((course) => !app.meta[course.id]?.archived), query, 3, (id) => courseSettings(id).explanationLanguage);
  });

  const places = $derived(open ? findPlaces(query, t).filter((p) => p.href !== '#/games/blocky' || canPlayBlocky()) : []);
  const notes = $derived(open ? searchNotes(app.courses.filter((course) => !app.meta[course.id]?.archived), app.progress, query) : []);
  const cards = $derived(open ? searchOwnCards(own.cards, query) : []);
  const nothing = $derived([results, places, terms, lessons, notes, cards].every((list) => list.length === 0));

  const showList = $derived(open && query.trim() !== '');

  // Also on typing: after Enter the box keeps the cursor with the list closed.
  function openList() {
    open = true;
    // Without storage there are no own cards to find.
    void loadOwnCards().catch(() => {});
  }

  function openHref(href: string) {
    location.hash = href;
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
    else if (places[0]) openHref(places[0].href);
    else if (lessons[0]) openLesson(lessons[0]);
    else navigate({ name: 'library' });
    open = false;
  }
</script>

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
      {#if places.length > 0}
        <li class="kh-results-head" role="presentation">{t('shell.searchPlaces')}</li>
        {#each places as place (place.href)}
          <li>
            <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => openHref(place.href)}>
              <span class="kh-result-title">{t(place.key)}</span>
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
