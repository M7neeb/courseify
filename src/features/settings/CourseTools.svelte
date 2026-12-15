<script lang="ts">
  // Course tools in a course's settings: questions reported as faulty (with one prompt to fix them
  // all), the course's videos for offline use, and sharing the course as a file.
  import { app, courseSettings, getCourse, navigate } from '../../core/state.svelte.ts';
  import { fixQuestionsPrompt, reportedQuestions } from '../../core/reports.ts';
  import { shareCourse, shareCourseLink } from '../../ui/shareCourse.ts';
  import { saveApkg } from '../../ui/ankiFile.ts';
  import { copyText } from '../../ui/clipboard.ts';
  import type { Course } from '../../core/types.ts';
  import { canSaveClips, courseClips, isSaved, removeClip, saveClip } from '../../core/offlineVideo.ts';
  import { t } from '../../i18n/i18n.ts';

  let { courseId }: { courseId: string } = $props();

  const course = $derived(getCourse(courseId));
  const reported = $derived(course ? reportedQuestions(course, app.progress[courseId]?.reports) : []);
  let copied = $state(false);
  let shareNote = $state('');

  async function copyFix() {
    if (!course) return;
    copied = await copyText(fixQuestionsPrompt($state.snapshot(course) as Course, $state.snapshot(reported) as typeof reported));
    setTimeout(() => (copied = false), 2500);
  }

  const clips = $derived(course && canSaveClips() ? courseClips(course) : []);
  let savedCount = $state<number | null>(null);
  let saving = $state<number | null>(null);
  let saveFailed = $state(false);

  async function countSaved(list: string[][]) {
    let n = 0;
    for (const files of list) if (await isSaved(files, document.baseURI).catch(() => false)) n++;
    return n;
  }

  $effect(() => {
    const list = clips;
    if (list.length === 0) return;
    let live = true;
    void countSaved(list).then((n) => {
      if (live) savedCount = n;
    });
    return () => {
      live = false;
    };
  });

  async function saveAll() {
    saveFailed = false;
    let n = 0;
    for (const files of clips) {
      saving = n + 1;
      try {
        if (!(await isSaved(files, document.baseURI))) await saveClip(files, document.baseURI);
        n++;
        savedCount = Math.max(savedCount ?? 0, n);
      } catch {
        saveFailed = true;
        break;
      }
    }
    saving = null;
    savedCount = await countSaved(clips);
  }

  async function removeAll() {
    for (const files of clips) await removeClip(files, document.baseURI).catch(() => {});
    savedCount = 0;
  }

  async function share() {
    if (!course) return;
    const data = $state.snapshot(course) as Course;
    const result = await shareCourse(data, t('share.text', { title: data.title }));
    shareNote = result === 'downloaded' ? t('share.downloaded') : '';
  }

  async function anki() {
    if (!course) return;
    const data = $state.snapshot(course) as Course;
    const ok = await saveApkg(data, courseSettings(data.id).questionLanguage, data.title).catch(() => false);
    shareNote = ok ? t('anki.saved') : t('anki.none');
  }

  async function shareLink() {
    if (!course) return;
    const data = $state.snapshot(course) as Course;
    const result = await shareCourseLink(data, t('share.linkText', { title: data.title }));
    shareNote = result === 'copied' ? t('share.linkCopied') : result === 'tooBig' ? t('share.linkTooBig') : result === 'failed' ? t('share.failed') : '';
  }
</script>

{#if course}
  <fieldset>
    <legend>{t('report.listTitle', { n: reported.length })}</legend>
    {#if reported.length === 0}
      <p class="muted small">{t('report.none')}</p>
    {:else}
      <ol class="report-list">
        {#each reported as r (r.question.id)}
          <li>
            <p class="report-prompt">{r.question.prompt}</p>
            <p class="muted small">{r.where} · {t('report.reason.' + r.report.reason)}{r.report.note ? ` · "${r.report.note}"` : ''}</p>
          </li>
        {/each}
      </ol>
      <ol class="small report-steps">
        <li>{t('report.step1')}</li>
        <li>{t('report.step2')}</li>
        <li>{t('report.step3')}</li>
      </ol>
      <div class="row">
        <button type="button" class="btn primary" onclick={copyFix}>{copied ? t('common.copied') : t('report.copyPrompt')}</button>
        <button type="button" class="btn" onclick={() => navigate({ name: 'import' })}>{t('report.import')}</button>
      </div>
    {/if}
  </fieldset>

  {#if clips.length > 0}
    <fieldset>
      <legend>{t('offline.videos')}</legend>
      <p class="muted small">{t('offline.videosHelp')}</p>
      {#if savedCount !== null}
        <p class="small" role="status">
          {saving !== null ? t('offline.saving', { n: saving, total: clips.length }) : t('offline.savedCount', { n: savedCount, total: clips.length })}
        </p>
      {/if}
      {#if saveFailed}<p class="small" role="alert">{t('offline.failed')}</p>{/if}
      <div class="row">
        <button type="button" class="btn primary" disabled={saving !== null || savedCount === clips.length} onclick={saveAll}>{t('offline.saveAll')}</button>
        {#if (savedCount ?? 0) > 0 && saving === null}
          <button type="button" class="btn" onclick={removeAll}>{t('offline.removeAll')}</button>
        {/if}
      </div>
    </fieldset>
  {/if}

  <fieldset>
    <legend>{t('share.title')}</legend>
    <p class="muted small">{t('share.help')}</p>
    <div class="row">
      <button type="button" class="btn" onclick={shareLink}>{t('share.link')}</button>
      <button type="button" class="btn" onclick={share}>{t('share.button')}</button>
      <button type="button" class="btn" onclick={anki}>{t('anki.export')}</button>
    </div>
    {#if shareNote}<p class="small" role="status">{shareNote}</p>{/if}
  </fieldset>
{/if}
