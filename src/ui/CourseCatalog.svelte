<script lang="ts">
  // Ready-made courses that come with the app: add one with a click, update it when a newer
  // version ships (progress stays), or open it.
  import { CATALOG, type CatalogEntry } from '../core/catalog.ts';
  import { validateCourse } from '../core/validate.ts';
  import { entryModuleId } from '../core/home.ts';
  import { app, getCourse, navigate, saveCourse, showToast } from '../core/state.svelte.ts';
  import CourseArt from './courses/CourseArt.svelte';
  import { shareText } from './shareText.ts';
  import { t } from '../i18n/i18n.ts';

  let {
    onlyMissing = false,
    news = false,
    compact = false,
    subject = '',
    highlight = '',
    shareable = false,
    titled = true
  }: { onlyMissing?: boolean; /** Leaves out what is in the library already in its newest version. */ news?: boolean; compact?: boolean; subject?: string; highlight?: string; shareable?: boolean; titled?: boolean } = $props();

  let busy = $state<string | null>(null);
  /** On a phone a course shows two lines about itself until it is asked for more. */
  let whole = $state<Record<string, boolean>>({});
  const entries = $derived(
    CATALOG.filter((entry) => (!onlyMissing || !app.courses.some((c) => c.id === entry.id)) && (!news || installedVersion(entry) !== entry.version) && (!subject || entry.subject === subject))
  );

  // A gallery link to one course scrolls to it once it is on screen.
  $effect(() => {
    if (!highlight) return;
    document.getElementById(`catalog-${highlight}`)?.scrollIntoView({ block: 'center' });
  });

  async function shareEntry(entry: CatalogEntry) {
    const link = `${location.href.split('#')[0]}#/gallery/${encodeURIComponent(entry.id)}`;
    const result = await shareText(`${t('gallery.shareText', { title: entry.title })}\n${link}`);
    if (result === 'copied') showToast(t('share.linkCopied'));
    else if (result === 'failed') showToast(t('share.failed'));
  }

  function installedVersion(entry: CatalogEntry): string | null {
    const course = app.courses.find((c) => c.id === entry.id);
    return course ? String(course.version ?? '') : null;
  }

  async function add(entry: CatalogEntry, open: boolean) {
    busy = entry.id;
    try {
      const result = validateCourse(await entry.load());
      if (!result.ok || !result.course) throw new Error(result.errors[0]);
      await saveCourse(result.course);
      showToast(t('catalog.added', { title: entry.title }));
      if (open) openCourse(entry.id);
    } catch {
      showToast(t('catalog.failed'));
    } finally {
      busy = null;
    }
  }

  function openCourse(id: string) {
    const course = getCourse(id);
    if (!course) return;
    const moduleId = entryModuleId(course, app.progress[id]);
    navigate(moduleId ? { name: 'unit', courseId: id, moduleId } : { name: 'player', courseId: id });
    window.scrollTo({ top: 0 });
  }
</script>

{#if entries.length > 0}
  <section class="cf-catalog" class:compact aria-labelledby={titled ? 'catalog-title' : undefined} aria-label={titled ? undefined : t('catalog.title')}>
    {#if titled}
      <h2 id="catalog-title">{t('catalog.title')}</h2>
      {#if !compact}<p class="muted small cf-hint">{t('catalog.hint')}</p>{/if}
    {/if}
    <ul>
      {#each entries as entry (entry.id)}
        {@const installed = installedVersion(entry)}
        <li class="cf-catalog-item" class:cf-catalog-picked={entry.id === highlight} id={`catalog-${entry.id}`}>
          <CourseArt course={entry} />
          <div class="cf-catalog-text">
            <div>
              <p class="cf-catalog-subject">{entry.subject}, {t('catalog.lessons', { n: entry.lessons })}</p>
              <h3>{entry.title}</h3>
            </div>
            <div class="cf-catalog-summary" class:open={whole[entry.id] || entry.id === highlight}>
              <p class="muted">{entry.summary}</p>
              {#if entry.id !== highlight}<button type="button" class="cf-link cf-small cf-catalog-more" aria-expanded={whole[entry.id] ?? false} onclick={() => (whole[entry.id] = !whole[entry.id])}>{t(whole[entry.id] ? 'home.showLess' : 'catalog.more')}</button>{/if}
            </div>
          </div>
          <div class="cf-catalog-actions">
            {#if installed === null}
              <button type="button" class="btn primary" disabled={busy !== null} onclick={() => add(entry, true)}>{busy === entry.id ? t('catalog.adding') : t('catalog.add')}</button>
            {:else}
              <button type="button" class="btn primary" onclick={() => openCourse(entry.id)}>{t('catalog.open')}</button>
              {#if installed !== entry.version}
                <button type="button" class="btn" disabled={busy !== null} onclick={() => add(entry, false)}>{busy === entry.id ? t('catalog.adding') : t('catalog.update')}</button>
              {:else}
                <span class="muted small">{t('catalog.installed')}</span>
              {/if}
            {/if}
            {#if shareable}<button type="button" class="btn" data-testid="gallery-share" onclick={() => shareEntry(entry)}>{t('gallery.share')}</button>{/if}
          </div>
        </li>
      {/each}
    </ul>
  </section>
{/if}
