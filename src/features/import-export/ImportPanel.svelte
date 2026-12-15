<script lang="ts">
  import { app, getCourse, navigate, restoreBackup, saveCourse, showToast } from '../../core/state.svelte.ts';
  import { analyzeImport, applyFinalExam, applyModule, applyQuestions, type ImportAnalysis } from '../../core/import.ts';
  import { clearReports } from '../../core/state.svelte.ts';
  import { flattenCourse } from '../../core/course-utils.ts';
  import { validateCourse } from '../../core/validate.ts';
  import { courseFromTerms, MIN_TERMS, parseTermList, type TermLanguage, type TermList } from '../../core/termList.ts';
  import type { Course } from '../../core/types.ts';
  import { copyText } from '../../ui/clipboard.ts';
  import { openApkg } from '../../ui/ankiFile.ts';
  import { t } from '../../i18n/i18n.ts';

  let text = $state('');
  // $state.raw: the parsed course must stay a plain object so it can be saved to IndexedDB.
  let analysis = $state.raw<ImportAnalysis | null>(null);
  let targetId = $state('');
  let mergeErrors = $state<string[]>([]);
  let copied = $state(false);
  let done = $state<{ courseId?: string; message: string } | null>(null);
  // Text that is not JSON but a list of "term - meaning" lines becomes a course right here.
  let termList = $state.raw<TermList | null>(null);
  let listTitle = $state('');
  let listLanguage = $state<TermLanguage>(app.settings.uiLanguage === 'de' ? 'de' : 'en');
  let fileName = '';
  // What an Anki deck had that could not become terms (cloze and picture-only cards).
  let ankiLeftOut = $state<{ cloze: number; empty: number } | null>(null);
  let reading = $state(false);

  const errors = $derived(analysis?.kind === 'error' ? analysis.errors : mergeErrors);
  const warnings = $derived(analysis && analysis.kind !== 'error' ? analysis.warnings : []);

  function check() {
    done = null;
    mergeErrors = [];
    analysis = analyzeImport(text);
    termList = null;
    if (analysis.kind === 'error') {
      const list = parseTermList(text);
      if (list.terms.length >= MIN_TERMS) {
        termList = list;
        analysis = null;
        if (!listTitle.trim()) listTitle = fileName;
        return;
      }
    }
    if (analysis.kind === 'module' || analysis.kind === 'exam' || analysis.kind === 'questions') {
      const hinted = analysis.courseId && getCourse(analysis.courseId) ? analysis.courseId : undefined;
      targetId = hinted ?? app.courses[0]?.id ?? '';
    }
  }

  async function onFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    fileName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    input.value = '';
    ankiLeftOut = null;
    if (/\.apkg$/i.test(file.name)) {
      await readAnki(file);
      return;
    }
    text = await file.text();
    check();
  }

  async function readAnki(file: File) {
    done = null;
    analysis = null;
    termList = null;
    mergeErrors = [];
    reading = true;
    try {
      const deck = await openApkg(file);
      if (deck.terms.length === 0) {
        mergeErrors = [t('import.anki.none')];
        return;
      }
      termList = { terms: deck.terms, separator: '\t', skipped: [], duplicates: deck.duplicates };
      listTitle = deck.title || fileName;
      ankiLeftOut = deck.cloze + deck.empty > 0 ? { cloze: deck.cloze, empty: deck.empty } : null;
    } catch {
      mergeErrors = [t('import.anki.failed')];
    } finally {
      reading = false;
    }
  }

  async function commit() {
    if (!analysis || analysis.kind === 'error') return;
    mergeErrors = [];
    if (analysis.kind === 'course') {
      const exists = getCourse(analysis.course.id) !== undefined;
      if (exists && !confirm(t('import.overwrite'))) return;
      await saveCourse(analysis.course);
      done = { courseId: analysis.course.id, message: t('import.success', { title: analysis.course.title }) };
    } else if (analysis.kind === 'module') {
      const found = getCourse(targetId);
      if (!found) return;
      const target = $state.snapshot(found) as Course;
      const merged = applyModule(target, analysis.module);
      if (!merged.ok || !merged.course) {
        mergeErrors = merged.errors;
        return;
      }
      await saveCourse(merged.course);
      done = { courseId: target.id, message: t('import.moduleDone', { title: analysis.module.title }) };
    } else if (analysis.kind === 'questions') {
      const found = getCourse(targetId);
      if (!found) return;
      const target = $state.snapshot(found) as Course;
      const merged = applyQuestions(target, analysis.questions);
      if (!merged.ok || !merged.course) {
        mergeErrors = merged.errors;
        return;
      }
      await saveCourse(merged.course);
      await clearReports(target.id, analysis.questions.map((q) => q.id));
      done = { courseId: target.id, message: t('import.questionsDone', { n: analysis.questions.length, title: target.title }) };
    } else if (analysis.kind === 'exam') {
      const found = getCourse(targetId);
      if (!found) return;
      const target = $state.snapshot(found) as Course;
      const merged = applyFinalExam(target, analysis.exam);
      if (!merged.ok || !merged.course) {
        mergeErrors = merged.errors;
        return;
      }
      await saveCourse(merged.course);
      done = { courseId: target.id, message: t('import.examDone', { title: target.title }) };
    } else {
      if (!confirm(t('import.backupConfirm'))) return;
      await restoreBackup(analysis.backup);
      done = { message: t('import.backupDone') };
    }
    showToast(done.message);
    text = '';
    analysis = null;
  }

  async function makeListCourse() {
    if (!termList || !listTitle.trim()) return;
    const check = validateCourse(courseFromTerms(termList.terms, { title: listTitle, language: listLanguage }));
    if (!check.ok || !check.course) {
      mergeErrors = check.errors;
      return;
    }
    const course = check.course;
    if (getCourse(course.id) !== undefined && !confirm(t('import.overwrite'))) return;
    await saveCourse(course);
    done = { courseId: course.id, message: t('import.terms.done', { title: course.title, n: termList.terms.length }) };
    showToast(done.message);
    text = '';
    termList = null;
    listTitle = '';
  }

  async function copyErrors() {
    copied = await copyText(errors.join('\n'));
    setTimeout(() => (copied = false), 2000);
  }
</script>

<section class="stack">
  <h1>{t('import.title')}</h1>
  <p class="lead">{t('import.intro')}</p>

  <div class="row">
    <label class="btn file-button">
      {t('import.pickFile')}
      <input type="file" accept=".json,application/json,.cpack,.txt,.csv,.tsv,text/plain,text/csv,.apkg" onchange={onFile} hidden />
    </label>
  </div>

  <label for="import-text">{t('import.paste')}</label>
  <textarea id="import-text" rows="10" bind:value={text} spellcheck="false" placeholder={t('import.pasteHint')}></textarea>
  <div class="row">
    <button type="button" class="btn primary" disabled={text.trim() === ''} onclick={check}>{t('import.check')}</button>
  </div>

  {#if errors.length > 0}
    <div class="notice bad" role="alert">
      <h2>{t('import.errors')}</h2>
      <ul>
        {#each errors as e (e)}<li>{e}</li>{/each}
      </ul>
      <button type="button" class="btn" onclick={copyErrors}>{copied ? t('common.copied') : t('import.copyErrors')}</button>
      <p class="muted small">{t('import.fixHint')}</p>
    </div>
  {/if}

  {#if analysis && analysis.kind !== 'error'}
    <div class="notice good">
      {#if analysis.kind === 'course'}
        {@const lessons = flattenCourse(analysis.course).length}
        <h2>{analysis.course.title}</h2>
        <p>{t('import.courseSummary', { modules: analysis.course.modules.length, lessons })}</p>
        {#if getCourse(analysis.course.id)}<p>{t('import.willReplace')}</p>{/if}
      {:else if analysis.kind === 'module' || analysis.kind === 'exam' || analysis.kind === 'questions'}
        <h2>{analysis.kind === 'module' ? analysis.module.title : analysis.kind === 'questions' ? t('import.questionsFound', { n: analysis.questions.length }) : t('import.examFound')}</h2>
        {#if app.courses.length === 0}
          <p>{t('import.noCourses')}</p>
        {:else}
          <label for="module-target">{analysis.kind === 'module' ? t('import.moduleTarget') : t('import.examTarget')}</label>
          <select id="module-target" bind:value={targetId}>
            {#each app.courses as c (c.id)}<option value={c.id}>{c.title}</option>{/each}
          </select>
        {/if}
      {:else}
        <h2>{t('import.backupFound', { n: analysis.backup.courses.length })}</h2>
      {/if}

      {#if warnings.length > 0}
        <details>
          <summary>{t('import.warnings', { n: warnings.length })}</summary>
          <ul>
            {#each warnings as w (w)}<li>{w}</li>{/each}
          </ul>
        </details>
      {/if}

      <button type="button" class="btn primary" disabled={(analysis.kind === 'module' || analysis.kind === 'exam' || analysis.kind === 'questions') && !targetId} onclick={commit}>
        {analysis.kind === 'backup' ? t('import.backupRestore') : t('import.confirm')}
      </button>
    </div>
  {/if}

  {#if reading}<p class="muted" role="status">{t('import.anki.reading')}</p>{/if}

  {#if termList}
    {@const shown = termList.terms.slice(0, 5)}
    <div class="notice good term-list">
      <h2>{t('import.terms.found', { n: termList.terms.length })}</h2>
      <p>{t('import.terms.intro')}</p>
      <table>
        <thead><tr><th>{t('import.terms.colTerm')}</th><th>{t('import.terms.colMeaning')}</th></tr></thead>
        <tbody>
          {#each shown as entry, i (i)}<tr><td>{entry.term}</td><td>{entry.meaning}</td></tr>{/each}
        </tbody>
      </table>
      {#if termList.terms.length > shown.length}<p class="muted small">{t('import.terms.more', { n: termList.terms.length - shown.length })}</p>{/if}
      {#if termList.skipped.length > 0}
        <p class="small">{t('import.terms.skipped', { n: termList.skipped.length, lines: termList.skipped.slice(0, 3).join(' · ') })}</p>
      {/if}
      {#if ankiLeftOut}
        <p class="small" data-testid="anki-left-out">{t('import.anki.leftOut', { cloze: ankiLeftOut.cloze, empty: ankiLeftOut.empty })}</p>
      {/if}
      {#if termList.duplicates.length > 0}
        <p class="small">{t('import.terms.duplicates', { terms: termList.duplicates.slice(0, 5).join(', ') })}</p>
      {/if}
      <label for="list-title">{t('import.terms.name')}</label>
      <input id="list-title" type="text" bind:value={listTitle} placeholder={t('import.terms.namePlaceholder')} />
      <label for="list-language">{t('import.terms.language')}</label>
      <select id="list-language" bind:value={listLanguage}>
        <option value="de">Deutsch</option>
        <option value="en">English</option>
      </select>
      <button type="button" class="btn primary" disabled={!listTitle.trim()} onclick={makeListCourse}>{t('import.terms.make')}</button>
    </div>
  {/if}

  {#if done}
    <div class="notice good" role="status">
      <p>{done.message}</p>
      {#if done.courseId}
        <button type="button" class="btn primary" onclick={() => navigate({ name: 'player', courseId: done!.courseId! })}>{t('library.open')}</button>
      {/if}
      <button type="button" class="btn" onclick={() => navigate({ name: 'library' })}>{t('nav.library')}</button>
    </div>
  {/if}
</section>
