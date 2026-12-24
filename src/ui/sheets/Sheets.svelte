<script lang="ts">
  // The worksheets of a test: pick files, see what was read from them, take them away again.
  import { dayKey } from '../../core/activity.ts';
  import { dated } from '../../core/listRecords.ts';
  import { fileKey, MAX_SHEETS, readingOfText, type Reading, type Sheet } from '../../core/sheets.ts';
  import { addSheet, removeSheet, sheets } from '../../core/sheetsStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import type { Clue } from '../../core/examScope.ts';
  import type { Task } from '../../core/types.ts';
  import { ACCEPT, readSheet, SheetError, type SheetProblem } from './read.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `list`: the sheets that count for this test. `room`: files of the course room that fit it. */
  let { task, list, room }: { task: Task; list: Sheet[]; room: Clue[] } = $props();
  const uid = $props.id();
  let busy = $state('');
  let failed = $state.raw<{ name: string; why: SheetProblem | 'full' | 'storage' }[]>([]);
  let pasted = $state('');
  let picker = $state<HTMLInputElement>();

  const unread = $derived(room.filter((f) => !list.some((s) => fileKey(s.name) === fileKey(f.text))));
  const letters = (s: Sheet) => s.text.replace(/\[p\. \d+\]\n?/g, '');

  async function keep(name: string, reading: Reading): Promise<void> {
    const there = sheets.list.some((s) => fileKey(s.name) === fileKey(name));
    if (!there && sheets.list.length >= MAX_SHEETS) throw 'full';
    await addSheet({ id: dated(new Date()).id, name, subject: task.subject, test: task.id, day: dayKey(new Date()), ...reading }).catch(() => {
      throw 'storage';
    });
  }

  async function pick(files: File[]) {
    if (busy || files.length === 0) return;
    const problems: typeof failed = [];
    let n = 0;
    for (const file of files) {
      busy = file.name;
      try {
        await keep(file.name, await readSheet(file));
        n += 1;
      } catch (error) {
        problems.push({ name: file.name, why: error instanceof SheetError ? error.code : error === 'full' || error === 'storage' ? error : 'broken' });
      }
    }
    busy = '';
    failed = problems;
    // The same file can be picked again.
    if (picker) picker.value = '';
    if (n > 0) showToast(t(n === 1 ? 'sheets.readOne' : 'sheets.read', { n }));
  }

  async function paste(event: SubmitEvent) {
    event.preventDefault();
    const reading = readingOfText(pasted);
    const n = list.filter((s) => s.name.startsWith(t('sheets.pastedName'))).length;
    try {
      await keep(`${t('sheets.pastedName')}${n > 0 ? ` ${n + 1}` : ''}`, reading);
      pasted = '';
      failed = [];
      showToast(t('sheets.readOne'));
    } catch (error) {
      failed = [{ name: t('sheets.pastedName'), why: error === 'full' ? 'full' : 'storage' }];
    }
  }
</script>

<section class="cf-homework-day cf-sheets" aria-labelledby="{uid}-title" data-testid="sheets">
  <h2 id="{uid}-title">{t('sheets.title')}</h2>
  <p class="cf-muted">{t('sheets.hint')}</p>
  {#if list.length > 0}
    <ul class="cf-sheets-list">
      {#each list as s (s.id)}
        <li>
          <div class="cf-topic-head"><span class="cf-task-text"><strong>{s.name}</strong><span class="cf-muted cf-small">{t(s.pages === 1 ? 'sheets.pagesOne' : 'sheets.pages', { n: s.pages })}</span></span><button type="button" class="cf-link" aria-label={t('topics.removeOne', { topic: s.name })} onclick={() => void removeSheet(s.id)}>{t('topics.remove')}</button></div>
          <details><summary aria-label={t('sheets.textOf', { name: s.name })}>{t('sheets.text')}</summary><p class="cf-sheets-text">{letters(s).slice(0, 3000)}{letters(s).length > 3000 ? ' …' : ''}</p></details>
        </li>
      {/each}
    </ul>
  {/if}
  <div class="cf-actions">
    <label class="cf-btn cf-btn-secondary cf-sheets-pick" aria-disabled={busy !== ''}>{t(list.length > 0 ? 'sheets.pickMore' : 'sheets.pick')}<input class="sr-only" type="file" multiple accept={ACCEPT} disabled={busy !== ''} bind:this={picker} onchange={(e) => void pick([...(e.currentTarget.files ?? [])])} /></label>
  </div>
  <p role="status" class:sr-only={!busy}>{busy ? t('sheets.reading', { name: busy }) : ''}</p>
  {#if failed.length > 0}
    <ul class="cf-sheets-failed" role="alert">
      {#each failed as f (f.name)}<li><strong>{f.name}</strong> {t(`sheets.problem.${f.why}`)}</li>{/each}
    </ul>
  {/if}
  <details>
    <summary>{t('sheets.paste')}</summary>
    <form class="cf-finds-add" onsubmit={paste}>
      <label class="cf-field"><span>{t('sheets.pasteLabel')}</span><textarea rows="4" bind:value={pasted}></textarea></label>
      <button type="submit" class="cf-btn cf-btn-secondary" disabled={pasted.trim().length < 3}>{t('sheets.pasteDo')}</button>
    </form>
  </details>
  {#if unread.length > 0}
    <details>
      <summary>{t(unread.length === 1 ? 'sheets.roomOne' : 'sheets.room', { n: unread.length })}</summary>
      <p class="cf-small">{t('sheets.roomHint')}</p>
      <ul>{#each unread as f (f.link)}<li><a href={f.link} target="_blank" rel="noreferrer">{f.text}</a></li>{/each}</ul>
    </details>
  {/if}
</section>
