<script lang="ts">
  // The learner sidebar: links in groups with the current page highlighted. Shared by every learner screen so the navigation never moves.
  import { activeCourses, app } from '../core/state.svelte.ts';
  import { listMistakes } from '../core/mistakes.ts';
  import { loadSchool, unseenChanges } from '../core/schoolStore.svelte.ts';
  import { isGamesRoute } from '../core/gamesArea.ts';
  import NavIcon from './NavIcon.svelte';
  import { t } from '../i18n/i18n.ts';

  void loadSchool().catch(() => {});
  const reviewCount = $derived(listMistakes(activeCourses(), app.progress, app.settings.questionLanguage).length);

  const groups = [
    {
      key: 'home.nav.myStuff',
      links: [
        { route: 'home', href: '#/home', icon: 'home', key: 'home.nav.today' },
        { route: 'calendar', href: '#/calendar', icon: 'calendar', key: 'calendar.title' },
        { route: 'homework', href: '#/homework', icon: 'homework', key: 'homework.title' },
        { route: 'library', href: '#/library', icon: 'library', key: 'home.nav.courses' },
        { route: 'notebook', href: '#/notebook', icon: 'subjects', key: 'pages.title' },
        { route: 'notes', href: '#/notes', icon: 'notes', key: 'mynotes.title' }
      ]
    },
    {
      key: 'home.nav.school',
      links: [
        { route: 'subjects', href: '#/subjects', icon: 'subjects', key: 'subjects.title' },
        { route: 'timetable', href: '#/timetable', icon: 'timetable', key: 'timetable.title' },
        { route: 'grades', href: '#/grades', icon: 'grades', key: 'grades.title' },
        { route: 'school', href: '#/school', icon: 'link', key: 'school.title' }
      ]
    },
    {
      key: 'home.nav.practice',
      links: [
        { route: 'session', href: '#/session', icon: 'play', key: 'session.title' },
        { route: 'review', href: '#/review', icon: 'review', key: 'home.nav.review' },
        { route: 'mycards', href: '#/my-cards', icon: 'cards', key: 'mycards.title' },
        { route: 'drills', href: '#/drills', icon: 'exercise', key: 'drills.nav' },
        { route: 'calc', href: '#/calc', icon: 'calc', key: 'calc.title' },
        { route: 'formulas', href: '#/formulas', icon: 'formula', key: 'formulas.title' },
        { route: 'focus', href: '#/focus', icon: 'timer', key: 'focus.title' },
        { route: 'games', href: '#/games', icon: 'games', key: 'games.nav' },
        { route: 'tests', href: '#/tests', icon: 'tests', key: 'tests.nav' }
      ]
    },
    {
      key: 'home.nav.newCourses',
      links: [
        { route: 'prompt', href: '#/prompt', icon: 'create', key: 'home.nav.create' },
        { route: 'import', href: '#/import', icon: 'import', key: 'home.nav.import' },
        { route: 'gallery', href: '#/gallery', icon: 'globe', key: 'gallery.title' }
      ]
    },
    {
      key: 'home.nav.myAccount',
      links: [
        { route: 'stats', href: '#/stats', icon: 'stats', key: 'home.nav.progress' },
        { route: 'profile', href: '#/profile', icon: 'profile', key: 'home.nav.profile' },
        { route: 'settings', href: '#/settings', icon: 'settings', key: 'home.nav.settings' }
      ]
    }
  ] as const;
</script>

<nav class="cf-learner-nav" aria-label={t('home.nav.label')}>
  {#each groups as group (group.key)}
    <p class="cf-learner-group">{t(group.key)}</p>
    <ul>
      {#each group.links as link (link.route)}
        {@const current = link.route === 'games' ? isGamesRoute(app.route) : app.route.name === link.route}
        <li>
          <a href={link.href} class:active={current} aria-current={current ? 'page' : undefined}>
            <NavIcon name={link.icon} size={18} />
            <span class="cf-learner-label">{t(link.key)}</span>
            {#if link.route === 'review' && reviewCount > 0}<span class="cf-count">{reviewCount}</span>{/if}
            {#if link.route === 'school' && unseenChanges().length > 0}<span class="cf-count"><span class="sr-only">{t('news.unread')} </span>{unseenChanges().length}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {/each}
</nav>
