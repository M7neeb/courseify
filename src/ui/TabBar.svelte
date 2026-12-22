<script lang="ts">
  // The bottom tab bar: on phones it replaces the learner sidebar, so the main screens are one tap
  // away instead of behind the menu. The Simple layout shows it on every screen size.
  // What a school day needs, the courses and the games. Settings lives in the account menu at the top right,
  // everything else in the menu at the top left.
  import { onMount } from 'svelte';
  import { activeCourses, app } from '../core/state.svelte.ts';
  import { listMistakes } from '../core/mistakes.ts';
  import { currentTab, dailyWaiting } from '../core/gamesArea.ts';
  import { dayKey } from '../core/puzzles.ts';
  import { chess, loadChess } from '../features/play/chessStore.svelte.ts';
  import NavIcon from './NavIcon.svelte';
  import { t } from '../i18n/i18n.ts';

  const reviewCount = $derived(listMistakes(activeCourses(), app.progress, app.settings.questionLanguage).length);

  // Six tabs share a 320 px phone, so the bar has its own short labels where German needs them.
  const tabs = [
    { route: 'home', href: '#/home', icon: 'home', key: 'home.nav.today' },
    { route: 'calendar', href: '#/calendar', icon: 'calendar', key: 'calendar.title' },
    { route: 'homework', href: '#/homework', icon: 'homework', key: 'tabs.homework' },
    { route: 'library', href: '#/library', icon: 'library', key: 'home.nav.courses' },
    { route: 'games', href: '#/games', icon: 'games', key: 'games.nav' },
    { route: 'review', href: '#/review', icon: 'review', key: 'tabs.review' }
  ] as const;

  const current = $derived(currentTab(app.route));
  const index = $derived(tabs.findIndex((tab) => tab.route === current));
  const puzzleWaiting = $derived(chess.loaded && dailyWaiting(chess.record.puzzles?.daily, dayKey()));

  // The daily dot needs the chess record; read it once the first screen has drawn.
  onMount(() => {
    const id = setTimeout(() => void loadChess(), 600);
    return () => clearTimeout(id);
  });
</script>

<nav class="cf-tabbar" aria-label={t('shell.tabs')} style:--tab-index={Math.max(index, 0)}>
  <span class="cf-tab-pill" class:shown={index >= 0} aria-hidden="true"></span>
  {#each tabs as tab (tab.route)}
    {@const active = current === tab.route}
    <a href={tab.href} class:active aria-current={active ? 'page' : undefined}>
      <span class="cf-tab-icon">
        <NavIcon name={tab.icon} size={22} />
        {#if tab.route === 'review' && reviewCount > 0}<span class="cf-tab-badge">{reviewCount > 99 ? '99+' : reviewCount}</span>{/if}
        {#if tab.route === 'games' && puzzleWaiting}<span class="cf-tab-dot" data-testid="games-dot"></span>{/if}
      </span>
      <span class="cf-tab-label">{t(tab.key)}</span>
      {#if tab.route === 'games' && puzzleWaiting}<span class="sr-only">, {t('games.dailyWaiting')}</span>{/if}
    </a>
  {/each}
</nav>
