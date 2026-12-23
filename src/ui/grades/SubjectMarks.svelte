<script lang="ts">
  // Everything about the marks of one subject: where it stands, the way there, each mark with what
  // it did, and what the next one has to be.
  import { editMark, finalMark, trend, type Mark, type NewMark, type Subject } from '../../core/grades.ts';
  import { bringBackMark, changeMarks } from '../../core/gradesStore.svelte.ts';
  import { app, showToast, updateSettings } from '../../core/state.svelte.ts';
  import { markDay, number, withUnit } from './format.ts';
  import MarkChart from './MarkChart.svelte';
  import MarkForm from './MarkForm.svelte';
  import NextMark from './NextMark.svelte';
  import RowButton from '../RowButton.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { subject: s, first }: { subject: Subject; /** Only this many of the newest marks until all are asked for. */ first?: number } = $props();
  let all = $state(false);
  const share = $derived(app.settings.written[s.key]);
  const points = $derived(trend(s.marks, share));
  const listed = $derived([...points].reverse());
  const both = $derived(s.marks.some((m) => m.oral) && s.marks.some((m) => !m.oral));
  let editing = $state('');
  const label = (m: Mark) => `${m.name || markDay(m.date)}, ${withUnit(m.value, m.scale)}`;

  async function save(id: string, mark: NewMark) {
    await changeMarks((all) => editMark(all, id, mark));
    editing = '';
  }
  async function remove(mark: Mark) {
    const copy = $state.snapshot(mark) as Mark;
    await changeMarks((all) => all.filter((m) => m.id !== copy.id));
    showToast(t('grades.deleted'), { actionLabel: t('common.undo'), onAction: () => void bringBackMark(copy) });
  }
  function setShare(value: string) {
    const { [s.key]: _, ...rest } = $state.snapshot(app.settings.written);
    void updateSettings({ written: value === '' ? rest : { ...rest, [s.key]: Number(value) } });
  }
</script>

{#if points.length > 1}<MarkChart {points} scale={s.scale} name={s.subject} />{/if}
{#if s.scale !== 'percent'}<p class="cf-grades-final">{t('grades.final')} <strong>{withUnit(finalMark(s.average), s.scale)}</strong></p>{/if}
<ul>
  {#each first && !all ? listed.slice(0, first) : listed as p (p.mark.id)}
    {@const m = p.mark}
    <li>
      {#if editing === m.id}
        <MarkForm mark={m} onSave={(mark) => save(m.id, mark)} onCancel={() => (editing = '')} />
      {:else}
        <span class="cf-grades-value">{number(m.value)}</span>
        <span class="cf-grades-what">
          {#if m.name}<span>{m.name}</span>{/if}
          <span class="cf-muted cf-small">{[markDay(m.date), m.oral ? t('grades.oralShort') : '', m.weight !== 1 ? t('grades.counts', { n: number(m.weight) }) : ''].filter(Boolean).join(', ')}{#if p.before !== null && p.before !== p.now}. {t('grades.moved', { before: number(p.before), now: number(p.now) })}{/if}</span>
        </span>
        <span class="cf-grades-do">
          <RowButton icon="edit" label={t('mycards.editLabel', { card: label(m) })} onclick={() => (editing = m.id)} />
          <RowButton icon="trash" label={t('mycards.deleteLabel', { card: label(m) })} onclick={() => remove(m)} />
        </span>
      {/if}
    </li>
  {/each}
</ul>
{#if first && listed.length > first}<button type="button" class="cf-link cf-marks-all" aria-expanded={all} onclick={() => (all = !all)}>{all ? t('home.showLess') : t('grades.allMarks', { n: listed.length })}</button>{/if}
{#if both}
  <label class="cf-grades-share"><span>{t('grades.share')}</span>
    <select value={share === undefined ? '' : String(share)} onchange={(e) => setShare(e.currentTarget.value)}>
      <option value="">{t('grades.shareNone')}</option>
      {#each [...new Set([30, 40, 50, 60, 70, 75, ...(share === undefined ? [] : [share])])].sort((a, b) => a - b) as n (n)}<option value={String(n)}>{t('grades.shareOf', { written: n, oral: 100 - n })}</option>{/each}
    </select>
  </label>
{/if}
<NextMark subject={s} />
