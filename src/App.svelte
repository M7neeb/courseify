<script lang="ts">
  // The app frame: a header with Explore and Search on the left, the
  // wordmark in the middle and the learner menu on the right. Learner pages (Courses, Review,
  // Progress, …) sit beside the "My stuff / My account" sidebar; course pages (unit, lesson,
  // exercise) get the dark header and their own course sidebar. On phones both sidebars move into
  // the menu drawer.
  import { trapTab } from './ui/focusTrap.ts';
  import { onMount } from 'svelte';
  import { app, dismissToast, initApp, runToastAction, showToast } from './core/state.svelte.ts';
  import { PALETTES, isHeadBand, themeCss } from './core/themes.ts';
  import { startSync } from './ui/sync/sync.svelte.ts';
  import FinishShared from './ui/sync/FinishShared.svelte';
  import { watchReminders } from './ui/reminders/reminders.svelte.ts';
  import SharedBar from './ui/sync/SharedBar.svelte';
  import Library from './features/library/Library.svelte';
  import Player from './features/player/Player.svelte';
  import ImportPanel from './features/import-export/ImportPanel.svelte';
  import AddFromLink from './features/import-export/AddFromLink.svelte';
  import Gallery from './features/library/Gallery.svelte';
  import NotebookArea from './features/notebook/NotebookArea.svelte';
  import Calc from './features/calc/Calc.svelte';
  import PlotPage from './features/calc/PlotPage.svelte';
  import ToolPage from './features/calc/ToolPage.svelte';
  import Formulas from './features/formulas/Formulas.svelte';
  import FormulaPage from './features/formulas/FormulaPage.svelte';
  import PromptBuilder from './features/prompt-builder/PromptBuilder.svelte';
  import Settings from './features/settings/Settings.svelte';
  import Stats from './features/stats/Stats.svelte';
  import Review from './features/review/Review.svelte';
  import Session from './features/session/Session.svelte';
  import SessionBar from './ui/session/SessionBar.svelte';
  import { session } from './ui/session/session.svelte.ts';
  import Focus from './features/focus/Focus.svelte';
  import Timetable from './features/timetable/Timetable.svelte';
  import Calendar from './features/calendar/Calendar.svelte';
  import { loadSchool } from './core/schoolStore.svelte.ts';
  import Subjects from './features/subjects/Subjects.svelte';
  import SubjectPage from './features/subjects/SubjectPage.svelte';
  import School from './features/school/School.svelte';
  import Homework from './features/homework/Homework.svelte';
  import PracticeTest from './features/homework/PracticeTest.svelte';
  import TestPlan from './features/homework/TestPlan.svelte';
  import TestScope from './features/homework/TestScope.svelte';
  import Grades from './features/grades/Grades.svelte';
  import MyCards from './features/my-cards/MyCards.svelte';
  import Notes from './features/notes/Notes.svelte';
  import Trash from './features/trash/Trash.svelte';
  import Home from './features/home/Home.svelte';
  import Profile from './features/profile/Profile.svelte';
  import CourseOutline from './features/player/CourseOutline.svelte';
  import Exercise from './features/exercise/Exercise.svelte';
  import Unit from './features/unit/Unit.svelte';
  import Challenge from './features/challenge/Challenge.svelte';
  import Cards from './features/cards/Cards.svelte';
  import QuickAdd from './ui/quick/QuickAdd.svelte';
  import { quick } from './ui/quick/quick.svelte.ts';
  import { tidyPhotos } from './ui/sync/photos.ts';
  import AskPanel from './ui/ask/AskPanel.svelte';
  import { ask, openAsk } from './ui/ask/ask.svelte.ts';
  import { noHelpHere } from './ui/ask/page.ts';
  import Shortcuts from './ui/Shortcuts.svelte';
  import Sheet from './features/sheet/Sheet.svelte';
  import GamesHub from './features/games/GamesHub.svelte';
  import AchievementToast from './features/play/AchievementToast.svelte';
  import { hidesTabBar, isGamesRoute } from './core/gamesArea.ts';
  import { fade } from 'svelte/transition';
  import { slideFrom, sink, motionMs } from './ui/motion.ts';
  import { needsDarkStrip } from './core/statusBar.ts';
  import { swipeBack } from './ui/swipeBack.ts';
  import Drills from './features/drills/Drills.svelte';
  import MockExam from './features/challenge/MockExam.svelte';
  import NavIcon from './ui/NavIcon.svelte';
  import SearchBox from './ui/SearchBox.svelte';
  import ExploreMenu from './ui/ExploreMenu.svelte';
  import LearnerNav from './ui/LearnerNav.svelte';
  import TabBar from './ui/TabBar.svelte';

  import Leaderboard from './features/leaderboard/Leaderboard.svelte';
  import GamerProfile from './features/leaderboard/GamerProfile.svelte';
  import JoinSheet from './features/leaderboard/JoinSheet.svelte';
  import { loadLeaderboard } from './features/leaderboard/leaderboard.svelte.ts';
  import News from './ui/news/News.svelte';
  import { t } from './i18n/i18n.ts';
  import { clockText } from './core/focus.ts';
  import { focus, resumeFocus } from './core/focusStore.svelte.ts';
  import { playCelebrate } from './ui/sound.ts';
  import { buzz } from './ui/haptics.ts';
  import { watchDiagrams } from './ui/diagrams.ts';
  import { watchGlossary } from './ui/glossaryLayer.ts';
  import { watchSay } from './ui/sayLayer.ts';

  const route = $derived(app.route);
  // The Tests pages carry the puzzle bank, chess and the games their boards, so they load only when opened.
  let testsArea: Promise<typeof import('./features/tests/TestsArea.svelte').default> | undefined;
  const loadTests = () => (testsArea ??= import('./features/tests/TestsArea.svelte').then((m) => m.default));
  let play: Promise<typeof import('./features/play/Play.svelte').default> | undefined;
  const loadPlay = () => (play ??= import('./features/play/Play.svelte').then((m) => m.default));
  let arcade: Promise<typeof import('./features/games/Arcade.svelte').default> | undefined;
  const loadArcade = () => (arcade ??= import('./features/games/Arcade.svelte').then((m) => m.default));
  const courseRoute = $derived(route.name === 'player' || route.name === 'unit' || route.name === 'exercise' || route.name === 'challenge' || route.name === 'cards' || route.name === 'sheet' || route.name === 'exam');
  let drawerOpen = $state(false);
  let profileMenuOpen = $state(false);
  // The header gets a shadow once the page moves under it.
  let scrolled = $state(false);

  const profileLabel = $derived(app.settings.profileName.trim() || t('profile.defaultName'));
  const initials = $derived(profileLabel.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toLocaleUpperCase());

  function closeProfileMenu() {
    profileMenuOpen = false;
  }

  let drawerEl: HTMLElement | undefined = $state();

  function onKeydown(event: KeyboardEvent) {
    if (drawerOpen) trapTab(event, drawerEl ?? null);
    // "/" jumps to the search box, as on most sites with one.
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const typing = (event.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"], .cm-editor');
      const box = document.getElementById('header-search');
      if (!typing && box && box.offsetParent !== null) {
        event.preventDefault();
        box.focus();
      }
    }
    // "n" for something new, from anywhere outside a lesson's own keys.
    if (event.key === 'n' && !event.ctrlKey && !event.metaKey && !event.altKey && app.ready && !app.focusMode && !noHelpHere() && !quick.open) {
      const busy = (event.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"], .cm-editor, [role="dialog"], dialog') || document.querySelector('dialog[open]');
      if (!busy && !isGamesRoute(route)) {
        event.preventDefault();
        quick.open = true;
      }
    }
    if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const typing = (event.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"], .cm-editor');
      if (!typing) {
        event.preventDefault();
        app.shortcutsOpen = true;
      }
    }
    if (event.key === 'Escape') {
      drawerOpen = false;
      profileMenuOpen = false;
    }
  }

  onMount(() => {
    // Theme palettes are generated from the themes module and injected once.
    const style = document.createElement('style');
    style.id = 'theme-vars';
    style.textContent = themeCss();
    document.head.appendChild(style);
    let leaveFocus = () => {};
    let leaveReminders = () => {};
    void initApp().then(() => {
      leaveFocus = resumeFocus((kind) => {
        if (app.settings.sounds) playCelebrate();
        buzz('right');
        if (app.route.name !== 'focus' && app.route.name !== 'session') showToast(t(kind === 'work' ? 'focus.done' : 'focus.breakOver'));
      });
      startSync();
      // Fetches what is new at school, if an app is connected.
      void loadSchool().catch(() => {});
      // Results played offline go out once the app is open again.
      void loadLeaderboard();
      leaveReminders = watchReminders();
      setTimeout(() => void tidyPhotos().catch(() => {}), 20_000);
    });
    watchDiagrams();
    watchGlossary();
    watchSay();
    return () => {
      style.remove();
      leaveFocus();
      leaveReminders();
    };
  });

  $effect(() => {
    const root = document.documentElement;
    root.dataset.theme = app.settings.theme;
    root.dataset.colorTheme = app.settings.colorTheme;
    root.style.setProperty('--base-size', app.settings.fontSize + 'px');
    root.lang = app.settings.uiLanguage;
    root.dataset.reduceMotion = String(app.settings.reduceMotion);
    root.dataset.readingFont = app.settings.readingFont;
    root.dataset.lineSpacing = app.settings.lineSpacing;
    root.dataset.layout = app.settings.layout;
  });

  // The Games area has its own dark look, header and menu included.
  $effect(() => {
    const root = document.documentElement;
    if (isGamesRoute(route)) root.dataset.area = 'games';
    else if (route.name === 'tests') root.dataset.area = 'tests';
    else delete root.dataset.area;
  });

  // The phone's status bar takes the header's colour. Reading the computed value covers the
  // theme, light or dark, the device setting and the Games area in one go.
  $effect(() => {
    void [app.settings.theme, app.settings.colorTheme, route];
    const paint = () => {
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      const header = getComputedStyle(document.documentElement).getPropertyValue('--head').trim();
      if (meta && header) meta.content = header;
      const dark = app.settings.theme === 'dark' || (app.settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
      const palette = PALETTES[app.settings.colorTheme]?.[dark ? 'dark' : 'light'];
      if (palette && isHeadBand(palette)) document.documentElement.dataset.headBand = 'true';
      else delete document.documentElement.dataset.headBand;
      if (needsDarkStrip(header)) document.documentElement.dataset.statusStrip = 'dark';
      else delete document.documentElement.dataset.statusStrip;
    };
    paint();
    const media = matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', paint);
    return () => media.removeEventListener('change', paint);
  });

  // "Always use the desktop layout": render the page 1100px wide on small screens and let the
  // browser scale it down, the way "request desktop site" works.
  $effect(() => {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    const desktop = app.settings.screenMode === 'desktop' && Math.min(screen.width, screen.height) < 900;
    meta.setAttribute('content', desktop ? 'width=1100, viewport-fit=cover' : 'width=device-width, initial-scale=1, viewport-fit=cover');
  });

  // Close the drawer and menus whenever the route changes, and start the new screen at the top
  // (a tab bar link would otherwise open halfway down the page). Going back returns to where you were.
  const scrollByHash = new Map<string, number>();
  let wentBack = false;
  onMount(() => {
    const remember = () => {
      scrollByHash.set(location.hash, window.scrollY);
      scrolled = window.scrollY > 4;
    };
    const back = () => (wentBack = true);
    // A tap outside the profile menu closes it.
    const outside = (event: PointerEvent) => {
      if (profileMenuOpen && !(event.target as Element | null)?.closest('.cf-user')) profileMenuOpen = false;
    };
    // A save that failed in the background (storage full, connection lost) says so once.
    let warned = false;
    const failed = (event: PromiseRejectionEvent) => {
      const name = (event.reason as { name?: string } | null)?.name ?? '';
      if (warned || !['QuotaExceededError', 'InvalidStateError', 'TransactionInactiveError', 'UnknownError', 'AbortError'].includes(name)) return;
      warned = true;
      showToast(t('storage.saveFailed'));
    };
    window.addEventListener('unhandledrejection', failed);
    window.addEventListener('scroll', remember, { passive: true });
    window.addEventListener('popstate', back);
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('scroll', remember);
      window.removeEventListener('unhandledrejection', failed);
      window.removeEventListener('popstate', back);
      document.removeEventListener('pointerdown', outside);
    };
  });
  $effect(() => {
    void route;
    drawerOpen = false;
    profileMenuOpen = false;
    const y = wentBack ? (scrollByHash.get(location.hash) ?? 0) : 0;
    wentBack = false;
    window.scrollTo({ top: 0 });
    // Wait for the page to draw before going back down to the old place.
    if (y > 0) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: y })));
  });

  let drawerClose: HTMLButtonElement | undefined = $state();
  $effect(() => {
    if (drawerOpen) drawerClose?.focus({ preventScroll: true });
  });
  function closeDrawer() {
    drawerOpen = false;
    document.querySelector<HTMLElement>('.cf-menu-btn')?.focus({ preventScroll: true });
  }

  // A new message can take over the box while the last one is leaving, and leaving boxes let taps through.
  let toastBox = $state<HTMLElement>();
  $effect(() => {
    if (app.toast && toastBox) toastBox.style.pointerEvents = '';
  });
</script>

<svelte:window onkeydown={onKeydown} />
<Shortcuts bind:open={app.shortcutsOpen} />

<div class="cf-app" class:with-ask={ask.open} use:swipeBack class:focus-mode={app.focusMode} class:cf-has-tabs={!courseRoute && !app.focusMode && !hidesTabBar(route)}>
  <SharedBar />
  {#if !app.focusMode}
    <header class="cf-header" class:scrolled>
      <div class="cf-header-inner">
        <div class="cf-header-left">
          <button
            type="button"
            class="cf-icon-btn cf-menu-btn"
            aria-label={t('shell.menu')}
            aria-expanded={drawerOpen}
            onclick={() => (drawerOpen = true)}
          >
            <NavIcon name="menu" />
          </button>
          <a class="cf-brand" href="#/home">
            <span class="cf-brand-mark" aria-hidden="true"></span>
            <span>{t('app.name')}</span>
          </a>
          <ExploreMenu />
          <a class="cf-head-link" class:active={isGamesRoute(route)} href="#/games" aria-current={isGamesRoute(route) ? 'page' : undefined}>
            <NavIcon name="games" size={20} />
            <span>{t('games.nav')}</span>
          </a>
          <div class="cf-search"><SearchBox /></div>
        </div>

        <div class="cf-header-right">
          <FinishShared />
          {#if focus.run && route.name !== 'focus' && route.name !== 'session'}
            <a class="cf-focus-chip" class:rest={focus.run.kind === 'break'} href={session.now ? '#/session' : '#/focus'} aria-label={t(focus.run.kind === 'work' ? 'focus.chip' : 'focus.chipBreak', { n: Math.ceil(focus.left / 60_000) })}>{clockText(focus.left)}</a>
          {/if}
          {#if app.ready && !noHelpHere()}
            <button type="button" class="cf-icon-btn cf-quick-btn" aria-label={t('quick.open')} title={t('quick.open')} onclick={() => (quick.open = true)}><NavIcon name="plus" size={24} /></button>
            <button type="button" class="cf-icon-btn cf-ask-btn" aria-label={t('ask.open')} title={t('ask.open')} aria-expanded={ask.open} onclick={() => (ask.open ? (ask.open = false) : openAsk())}><NavIcon name="ask" size={22} /></button>
          {/if}
          <details class="cf-user" bind:open={profileMenuOpen}>
            <summary aria-label={`${profileLabel}, ${t('profile.openMenu')}`}>
              <span class="cf-user-avatar" style:background={app.settings.profileColor} aria-hidden="true">{initials}</span>
              <span class="cf-user-name">{profileLabel}</span><span class="cf-caret" aria-hidden="true"></span>
            </summary>
            <div class="cf-user-menu">
              <a href="#/profile" onclick={closeProfileMenu}>{t('profile.title')}</a>
              <a href="#/stats" onclick={closeProfileMenu}>{t('home.nav.progress')}</a>
              <a href="#/settings" onclick={closeProfileMenu}>{t('nav.settings')}</a>
              <hr />
              <a href="#/calendar" onclick={closeProfileMenu}>{t('calendar.title')}</a>
              <a href="#/homework" onclick={closeProfileMenu}>{t('homework.title')}</a>
              <a href="#/subjects" onclick={closeProfileMenu}>{t('subjects.title')}</a>
              <a href="#/school" onclick={closeProfileMenu}>{t('school.title')}</a>
              <hr />
              <a href="#/trash" onclick={closeProfileMenu}>{t('nav.trash')}</a>
            </div>
          </details>
        </div>
      </div>
    </header>
    {#if app.ready && route.name !== 'session'}<SessionBar />{/if}
  {/if}

  {#if drawerOpen && !app.focusMode}
    <div class="cf-overlay" role="presentation" onclick={closeDrawer} transition:fade={{ duration: motionMs(220) }}></div>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_element_to_interactive_role -->
    <aside
      bind:this={drawerEl}
      class="cf-drawer"
      in:slideFrom={{ duration: motionMs(320) }}
      out:slideFrom={{ duration: motionMs(200) }}
      role="dialog"
      aria-modal="true"
      aria-label={t('nav.label')}
      onclick={(e) => {
        // A link to the page you are on changes no route, so close here too.
        if ((e.target as HTMLElement).closest('a')) drawerOpen = false;
      }}
    >
      <div class="cf-drawer-head">
        <span>{t('app.name')}</span>
        <button type="button" class="cf-icon-btn" bind:this={drawerClose} aria-label={t('shell.close')} onclick={closeDrawer}>
          <NavIcon name="close" />
        </button>
      </div>
      <div class="cf-drawer-search"><SearchBox id="menu-search" /></div>
      {#if route.name === 'player'}
        <div class="cf-drawer-outline"><CourseOutline courseId={route.courseId} lessonId={route.lessonId} /></div>
      {/if}
      <LearnerNav />
    </aside>
  {/if}

  {#if !app.ready}
    <div class="loading" role="status">
      <span class="spinner" aria-hidden="true"></span>
      <span>{t('app.loading')}</span>
    </div>
  {:else if route.name === 'home'}
    <Home />
  {:else if route.name === 'unit'}
    <Unit courseId={route.courseId} moduleId={route.moduleId} />
  {:else if route.name === 'player'}
    <div class="cf-course-layout">
      {#if !app.focusMode}
        <aside class="cf-course-side"><CourseOutline courseId={route.courseId} lessonId={route.lessonId} /></aside>
      {/if}
      <main class="cf-course-main"><Player courseId={route.courseId} lessonId={route.lessonId} /></main>
    </div>
  {:else if route.name === 'exercise'}
    <main class="cf-page cf-page-narrow"><Exercise courseId={route.courseId} skillId={route.skillId} /></main>
  {:else if route.name === 'cards'}
    <main class="cf-page cf-page-narrow"><Cards courseId={route.courseId} /></main>
  {:else if route.name === 'sheet'}
    <main class="cf-page cf-page-sheet"><Sheet courseId={route.courseId} moduleId={route.moduleId} /></main>
  {:else if route.name === 'challenge'}
    <main class="cf-page cf-page-narrow"><Challenge courseId={route.courseId} /></main>
  {:else if route.name === 'exam'}
    <main class="cf-page cf-page-narrow">{#key route.taskId}<MockExam courseId={route.courseId} taskId={route.taskId} />{/key}</main>
  {:else}
    <div class="cf-page cf-with-nav">
      <LearnerNav />
      <main class="cf-main">
        {#if route.name === 'library'}
          <Library />
        {:else if route.name === 'import'}
          <ImportPanel />
        {:else if route.name === 'add'}
          <AddFromLink data={route.data} />
        {:else if route.name === 'notebook'}
          {#key `${route.subject}/${route.page}`}<NotebookArea subject={route.subject} page={route.page} />{/key}
        {:else if route.name === 'calc'}
          {#key route.id}{#if route.id === 'plot'}<PlotPage />{:else if route.id}<ToolPage id={route.id} />{:else}<Calc />{/if}{/key}
        {:else if route.name === 'formulas'}
          {#key route.id}{#if route.id}<FormulaPage id={route.id} />{:else}<Formulas />{/if}{/key}
        {:else if route.name === 'gallery'}
          <Gallery id={route.id} />
        {:else if route.name === 'prompt'}
          <PromptBuilder />
        {:else if route.name === 'stats'}
          <Stats />
        {:else if route.name === 'review'}
          <Review />
        {:else if route.name === 'profile'}
          <Profile />
        {:else if route.name === 'session'}
          <Session />
        {:else if route.name === 'focus'}
          <Focus />
        {:else if route.name === 'calendar'}
          {#key route.day}<Calendar day={route.day} />{/key}
        {:else if route.name === 'subjects'}
          {#if route.key}{#key route.key}<SubjectPage subjectId={route.key} />{/key}{:else}<Subjects />{/if}
        {:else if route.name === 'school'}
          <School />
        {:else if route.name === 'timetable'}
          <Timetable />
        {:else if route.name === 'homework'}
          {#if route.paper}{#key route.paper}<PracticeTest id={route.paper} />{/key}{:else if route.scope}{#key route.scope}<TestScope id={route.scope} />{/key}{:else if route.plan}{#key route.plan}<TestPlan id={route.plan} />{/key}{:else}<Homework />{/if}
        {:else if route.name === 'grades'}
          <Grades />
        {:else if route.name === 'mycards'}
          {#key `${route.study}/${route.way}/${route.deck}/${route.picture}/${route.add}/${route.ready}`}<MyCards add={route.add} ready={route.ready} deck={route.deck} study={route.study} way={route.way} picture={route.picture} />{/key}
        {:else if route.name === 'notes'}
          <Notes />
        {:else if route.name === 'trash'}
          <Trash />
        {:else if route.name === 'drills'}
          {#key route.id}<Drills id={route.id} />{/key}
        {:else if route.name === 'games' && route.game}
          {#await loadArcade() then Arcade}<Arcade game={route.game} daily={route.daily} />{/await}
        {:else if route.name === 'games'}
          <GamesHub />
        {:else if route.name === 'leaderboard'}
          <Leaderboard board={route.board} />
        {:else if route.name === 'gamer'}
          {#key route.id}<GamerProfile id={route.id} />{/key}
        {:else if route.name === 'play'}
          {#await loadPlay() then Play}<Play view={route.view} id={route.id} />{/await}
        {:else if route.name === 'tests'}
          {#await loadTests() then TestsArea}
            <TestsArea test={route.test} view={route.view} id={route.id} />
          {/await}
        {:else}
          <Settings section={route.section} courseId={route.courseId} />
        {/if}
      </main>
    </div>
  {/if}
</div>

{#if !courseRoute && !app.focusMode && app.ready && !hidesTabBar(route)}
  <TabBar />
{/if}

{#if isGamesRoute(route)}
  <AchievementToast />
{/if}

{#if app.ready && quick.open}
  <QuickAdd />
{/if}

{#if app.ready && ask.open}
  <AskPanel />
{/if}

{#if app.ready}
  <JoinSheet />
  <News {drawerOpen} />
{/if}

{#if app.toast}
  <div class="toast" role="status" bind:this={toastBox} out:sink={{ duration: motionMs(200) }}>
    <span>{app.toast.message}</span>
    {#if app.toast.actionLabel}
      <button type="button" class="toast-action" onclick={runToastAction}>{app.toast.actionLabel}</button>
    {/if}
    <button type="button" class="toast-close" aria-label={t('common.dismiss')} onclick={dismissToast}>×</button>
  </div>
{/if}
