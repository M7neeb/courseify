<script lang="ts">
  // Writing a page. Every block is a field that looks like the finished text; the bar above turns the
  // current one into a heading, a list, a term and so on. Saved by itself.
  import { onMount, tick, untrack } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { blocksFromText, isBlank, isEmptyPage, joinPage, kindFromStart, newBlock, pageText, termsOf, writePage, type BlockKind, type NoteBlock, type NotePage } from '../../core/pages.ts';
  import { bringBackPage, changePages, notePages } from '../../core/pagesStore.svelte.ts';
  import { addOwnCards } from '../../core/ownCardsStore.svelte.ts';
  import { showToast, stillHere } from '../../core/state.svelte.ts';
  import { subjectKey } from '../../core/subjects.ts';
  import { loadSubjectNotes, subjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { copyText } from '../../ui/clipboard.ts';
  import { dateText } from '../../ui/homework/days.ts';
  import { taskName } from '../../ui/homework/plan.ts';
  import AddPhoto from '../../ui/photos/AddPhoto.svelte';
  import PageRead from '../../ui/notebook/PageRead.svelte';
  import { bookHref, noteBlocks, summaryBlocks } from '../../ui/notebook/start.ts';
  import { subjectColor } from '../../ui/subjects/color.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import Block from './Block.svelte';

  let { page }: { page: NotePage } = $props();
  void loadTasks().catch(() => {});
  void loadSubjectNotes().catch(() => {});

  // ---------- the draft, and saving it ----------

  /** The state the draft started from: what differs from it was written here. */
  let base = untrack(() => $state.snapshot(page) as NotePage);
  let title = $state(untrack(() => page.title));
  let test = $state(untrack(() => page.test ?? ''));
  let blocks = $state<NoteBlock[]>(untrack(() => ($state.snapshot(page.blocks) as NoteBlock[]).concat(page.blocks.length === 0 ? [newBlock()] : [])));
  let dirty = $state(false);
  let failed = $state(false);
  let gone = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function changed() {
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(() => void save(), 800);
  }

  let saving: Promise<void> = Promise.resolve();
  function save(): Promise<void> {
    clearTimeout(timer);
    saving = saving.then(async () => {
      if (!dirty || gone) return;
      dirty = false;
      const draft = $state.snapshot({ title, blocks }) as { title: string; blocks: NoteBlock[] };
      const mine = writePage(base, { ...draft, test: test || null });
      let stored = mine;
      try {
        await changePages((all) => {
          const there = all.find((x) => x.id === page.id);
          stored = there ? joinPage(there, mine) : mine;
          return [...all.filter((x) => x.id !== page.id), stored];
        });
        failed = false;
      } catch {
        dirty = true;
        failed = true;
        return;
      }
      take(stored, draft);
    });
    return saving;
  }

  /** Brings in what another device wrote, without touching what is being typed. */
  function take(stored: NotePage, draft: { title: string; blocks: readonly NoteBlock[] }) {
    base = stored;
    const now = new Map(blocks.map((b) => [b.id, b]));
    const was = new Map(draft.blocks.map((b) => [b.id, b]));
    const same = stored.blocks.length === draft.blocks.length && stored.blocks.every((b, i) => b.id === draft.blocks[i]!.id && b.text === draft.blocks[i]!.text && b.more === draft.blocks[i]!.more && b.kind === draft.blocks[i]!.kind);
    if (same) return;
    // Typed on since the draft was taken: that stays, and is saved next.
    if (dirty) return;
    blocks = stored.blocks.map((b) => {
      const mine = now.get(b.id);
      return mine && was.has(b.id) && mine.text === b.text && mine.more === b.more && mine.kind === b.kind ? mine : ($state.snapshot(b) as NoteBlock);
    });
    title = stored.title;
  }

  // A sync brought a newer version while nobody typed here.
  $effect(() => {
    const there = notePages.pages.find((x) => x.id === page.id);
    if (!there || there.changedAt === untrack(() => base.changedAt)) return;
    untrack(() => {
      if (!dirty) take($state.snapshot(there) as NotePage, $state.snapshot({ title, blocks }) as { title: string; blocks: NoteBlock[] });
    });
  });

  onMount(() => {
    const hide = () => document.visibilityState === 'hidden' && void save();
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', save);
    if (isEmptyPage(page)) titleField?.focus();
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', save);
      const empty = isEmptyPage({ title, blocks });
      void save().then(() => {
        // Nothing was written: no empty page stays behind.
        if (empty && !gone) void changePages((all) => all.filter((x) => x.id !== page.id));
      });
    };
  });

  // ---------- moving between blocks ----------

  let sheet = $state<HTMLElement>();
  let titleField = $state<HTMLTextAreaElement>();
  let active = $state('');
  const at = $derived(blocks.findIndex((b) => b.id === active));
  const current = $derived(blocks[at]);

  async function focus(id: string, where: 'start' | 'end' | number = 'end', field: 'text' | 'more' = 'text') {
    active = id;
    await tick();
    const el = sheet?.querySelector<HTMLTextAreaElement>(`[data-block='${id}'] [data-field='${field}']`);
    if (!el) return;
    el.focus();
    const pos = where === 'start' ? 0 : where === 'end' ? el.value.length : where;
    el.setSelectionRange(pos, pos);
  }
  function insert(index: number, ...list: NoteBlock[]) {
    blocks.splice(index, 0, ...list);
    changed();
  }

  const PLAIN: readonly BlockKind[] = ['p', 'h', 'li', 'nr', 'key'];
  /** What Enter goes on with. */
  const nextKind = (kind: BlockKind): BlockKind => (kind === 'li' || kind === 'nr' || kind === 'term' ? kind : 'p');

  function key(event: KeyboardEvent, field: 'text' | 'more') {
    const el = event.currentTarget as HTMLTextAreaElement;
    const b = current;
    if (!b || event.isComposing) return;
    const [from, to] = [el.selectionStart, el.selectionEnd];
    if (event.key === 'Enter' && !event.shiftKey && b.kind !== 'table') {
      event.preventDefault();
      if (b.kind === 'term' && field === 'text' && !b.more?.trim() && b.text.trim()) return void focus(b.id, 'end', 'more');
      // Enter on an empty line of a list ends the list.
      if (isBlank(b) && b.kind !== 'p' && b.kind !== 'photo') return turn('p');
      const splits = PLAIN.includes(b.kind);
      const next = newBlock(nextKind(b.kind), splits ? b.text.slice(to) : '');
      if (next.kind === 'term') next.more = '';
      if (splits) b.text = b.text.slice(0, from);
      insert(at + 1, next);
      return void focus(next.id, 'start');
    }
    if (event.key === 'Backspace' && from === 0 && to === 0) {
      if (field === 'more') return event.preventDefault(), void focus(b.id);
      const before = blocks[at - 1];
      if (b.kind !== 'p' && PLAIN.includes(b.kind)) return event.preventDefault(), turn('p');
      if (isBlank(b) && blocks.length > 1) {
        event.preventDefault();
        blocks.splice(at, 1);
        changed();
        return void (before ? focus(before.id, 'end', before.kind === 'term' ? 'more' : 'text') : focus(blocks[0]!.id, 'start'));
      }
      if (b.kind === 'p' && before && PLAIN.includes(before.kind)) {
        event.preventDefault();
        const seam = before.text.length;
        before.text += b.text;
        blocks.splice(at, 1);
        changed();
        return void focus(before.id, seam);
      }
    }
    // Past the first or the last line the arrows go on to the next block.
    if (event.key === 'ArrowUp' && from === to && !el.value.slice(0, from).includes('\n') && caretOnEdge(el, 'top')) step(-1, event);
    if (event.key === 'ArrowDown' && from === to && !el.value.slice(to).includes('\n') && caretOnEdge(el, 'bottom')) step(1, event);
  }
  /** Long lines wrap, so only the very start or end is sure to be on the edge there. */
  function caretOnEdge(el: HTMLTextAreaElement, edge: 'top' | 'bottom'): boolean {
    const lines = Math.round(el.scrollHeight / (parseFloat(getComputedStyle(el).lineHeight) || el.scrollHeight));
    return lines <= 1 || (edge === 'top' ? el.selectionStart === 0 : el.selectionEnd === el.value.length);
  }
  function step(by: number, event: KeyboardEvent) {
    const to = blocks[at + by];
    if (!to) return;
    event.preventDefault();
    void focus(to.id, by < 0 ? 'end' : 'start');
  }

  function typed(b: NoteBlock) {
    const start = b.kind === 'p' ? kindFromStart(b.text) : null;
    if (start && !b.text.includes('\n')) {
      b.kind = start.kind;
      b.text = start.text;
      void focus(b.id, 'start');
    }
    changed();
  }

  function paste(event: ClipboardEvent) {
    const raw = event.clipboardData?.getData('text/plain') ?? '';
    const b = current;
    if (!b || b.kind === 'table' || !/[\n\t]/.test(raw.trim())) return;
    event.preventDefault();
    const list = blocksFromText(raw);
    if (list.length === 0) return;
    if (isBlank(b) && b.kind === 'p') blocks.splice(at, 1, ...list);
    else blocks.splice(at + 1, 0, ...list);
    changed();
    void focus(list.at(-1)!.id);
  }

  // ---------- the bar ----------

  const KINDS: readonly BlockKind[] = ['p', 'h', 'li', 'nr', 'term', 'key', 'formula', 'table'];

  function turn(kind: BlockKind) {
    const b = current;
    // A line changes its look; a term, a formula or a table is something new behind it. "Ohm: the unit" is a term already.
    const fits = !!b && (isBlank(b) || (PLAIN.includes(b.kind) && (PLAIN.includes(kind) || (kind === 'term' && /\S:\s+\S/.test(b.text)))));
    if (!b || b.kind === 'photo' || !fits) {
      const next = newBlock(kind);
      if (kind === 'term') next.more = '';
      insert(b ? at + 1 : blocks.length, next);
      return void focus(next.id);
    }
    if (kind === b.kind && kind !== 'p') kind = 'p';
    if (kind === 'term') {
      const [front, ...rest] = b.text.split(/:\s+/);
      if (rest.length > 0) b.text = front!;
      b.more = rest.join(': ');
    } else if (b.kind === 'term') {
      b.text = [b.text, b.more].filter((x) => x?.trim()).join(': ');
      delete b.more;
    }
    b.kind = kind;
    changed();
    void focus(b.id);
  }
  function move(by: number) {
    const b = current;
    if (!b || !blocks[at + by]) return;
    const from = at;
    blocks.splice(from, 1);
    blocks.splice(from + by, 0, b);
    changed();
    void focus(b.id);
  }
  function drop(index = at) {
    const b = blocks[index];
    if (!b) return;
    const copy = $state.snapshot(b) as NoteBlock;
    blocks.splice(index, 1);
    if (blocks.length === 0) blocks.push(newBlock());
    changed();
    active = '';
    if (!isBlank(copy)) showToast(t('pages.blockGone'), { actionLabel: t('common.undo'), onAction: () => insert(Math.min(index, blocks.length), { ...copy, id: newBlock().id }) });
  }
  let photos = $state<string[]>([]);
  $effect(() => {
    if (photos.length === 0) return;
    const list = photos.map((photo) => newBlock('photo', '', new Date(), { photo }));
    photos = [];
    untrack(() => insert(current ? (isBlank(current) ? at : at + 1) : blocks.length, ...list));
  });
  function goOn() {
    const last = blocks.at(-1);
    if (last && isBlank(last) && last.kind === 'p') return void focus(last.id);
    const next = newBlock();
    insert(blocks.length, next);
    void focus(next.id);
  }
  const numbers = $derived.by(() => {
    let n = 0;
    return blocks.map((b) => (n = b.kind === 'nr' ? n + 1 : 0));
  });

  // ---------- reading, printing, cards ----------

  let mode = $state<'write' | 'read' | 'quiz'>('write');
  const today = $derived(dayKey(new Date(clock.now)));
  const own = $derived(subjectKey(page.subject));
  const tests = $derived(homework.tasks.filter((x) => x.kind === 'test' && ((!x.done && x.due >= today && subjectKey(x.subject) === own) || x.id === test)).sort((a, b) => a.due.localeCompare(b.due)));
  const notes = $derived(subjectNotes.notes.filter((n) => subjectKey(n.subject) === own));
  const terms = $derived(termsOf({ blocks }));
  const askable = $derived(terms.length + blocks.filter((b) => b.kind === 'formula' && b.text.includes('=')).length);
  const blank = $derived(blocks.every(isBlank));

  function fill(list: NoteBlock[], name = '') {
    blocks = list;
    if (name && !title.trim()) title = name;
    changed();
  }
  async function toCards() {
    const { added } = await addOwnCards(terms, page.subject);
    showToast(added === 0 ? t('formulas.cardsThere') : t(added === 1 ? 'formulas.cardsAddedOne' : 'formulas.cardsAdded', { n: added, deck: page.subject }));
  }
  async function print() {
    mode = 'read';
    await tick();
    window.print();
  }
  async function copy() {
    showToast((await copyText(pageText({ title, blocks }))) ? t('pages.copied') : t('mynotes.copyFailed'));
  }
  async function remove() {
    const here = stillHere();
    await save();
    gone = true;
    const kept = $state.snapshot(notePages.pages.find((x) => x.id === page.id) ?? page) as NotePage;
    await changePages((all) => all.filter((x) => x.id !== page.id));
    if (here()) location.hash = bookHref(page.subject);
    showToast(t('pages.deleted'), { actionLabel: t('common.undo'), onAction: () => void bringBackPage(kept) });
  }
</script>

<article class="cf-page-edit" style={subjectColor(page.subject)}>
  <p class="cf-testplan-back"><a href={bookHref(page.subject)}>{page.subject}</a></p>
  <div class="cf-page-top">
    {#if mode === 'write'}<h1 class="sr-only">{title.trim() || t('pages.untitled')}</h1><textarea class="cf-page-title" rows="1" maxlength="160" aria-label={t('pages.titleField')} placeholder={t('pages.titleField')} bind:this={titleField} bind:value={title} oninput={changed} onfocus={() => (active = '')} onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void focus(blocks[0]!.id, 'start'); } }}></textarea>
    {:else}<h1 class="cf-page-title">{title.trim() || t('pages.untitled')}</h1>{/if}
    <p class="cf-page-meta">
      <span>{dateText(dayKey(new Date(page.createdAt)))}</span>
      {#if tests.length > 0}<label><span class="sr-only">{t('pages.test')}</span><select bind:value={test} onchange={changed}><option value="">{t('pages.noTest')}</option>{#each tests as x (x.id)}<option value={x.id}>{t('pages.forTest', { test: x.text || taskName(x) })}</option>{/each}</select></label>{/if}
      <span class="cf-page-saved" role="status">{failed ? t('pages.notSaved') : dirty ? '' : t('pages.saved')}</span>
    </p>
  </div>

  <div class="cf-segmented cf-page-mode" role="group" aria-label={t('pages.mode')}>
    {#each ['write', 'read', 'quiz'] as const as m (m)}<button type="button" aria-pressed={mode === m} disabled={m === 'quiz' && askable === 0} onclick={() => { void save(); mode = m; }}>{t(`pages.mode.${m}`)}</button>{/each}
  </div>

  {#if mode === 'write'}
    <!-- Pressing a button here must not take the cursor out of the text. -->
    <div class="cf-page-bar" role="toolbar" tabindex="-1" aria-label={t('pages.bar')} onmousedown={(e) => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault(); }}>
      {#each KINDS as k (k)}<button type="button" aria-pressed={current?.kind === k} onclick={() => turn(k)}>{t(`pages.kind.${k}`)}</button>{/each}
      <AddPhoto bind:ids={photos} />
      {#if current}
        <span class="cf-page-bar-gap"></span>
        <button type="button" class="sign" aria-label={t('pages.up')} title={t('pages.up')} disabled={at === 0} onclick={() => move(-1)}>↑</button>
        <button type="button" class="sign" aria-label={t('pages.down')} title={t('pages.down')} disabled={at === blocks.length - 1} onclick={() => move(1)}>↓</button>
        <button type="button" onclick={() => drop()}>{t('pages.dropBlock')}</button>
      {/if}
    </div>
    <div class="cf-page-sheet-edit" bind:this={sheet}>
      {#each blocks as b, i (b.id)}
        <Block block={b} number={numbers[i]} active={active === b.id} hint={i === 0 && blocks.length === 1 ? t('pages.hint.first') : ''} onfocus={() => { if (active !== b.id) { active = b.id; if (b.kind === 'formula' || b.kind === 'table') void focus(b.id); } }} onkey={key} onpaste={paste} oninput={() => typed(b)} onphoto={() => drop(i)} />
      {/each}
      <button type="button" class="cf-page-more" onclick={goOn}>{t('pages.goOn')}</button>
    </div>
    {#if blank}
      <div class="cf-page-start">
        {#each tests.slice(0, 2) as x (x.id)}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => { test = x.id; fill(summaryBlocks(x), t('pages.summaryTitle', { test: x.text || x.subject })); }}>{t('pages.startSummary', { test: x.text || x.subject })}</button>{/each}
        {#if notes.length > 0}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => fill(noteBlocks(notes))}>{t(notes.length === 1 ? 'pages.startNotesOne' : 'pages.startNotes', { n: notes.length })}</button>{/if}
      </div>
    {/if}
  {:else}
    {#if mode === 'quiz'}<p class="cf-muted">{t('pages.quizIntro')}</p>{/if}
    {#key mode}<PageRead page={{ blocks, subject: page.subject }} cover={mode === 'quiz'} />{/key}
  {/if}

  {#if !blank || title.trim()}
    <div class="cf-actions cf-page-do">
      {#if terms.length > 0}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => void toCards()}>{t(terms.length === 1 ? 'pages.termsToCardsOne' : 'pages.termsToCards', { n: terms.length })}</button>{/if}
      <button type="button" class="cf-btn cf-btn-ghost" onclick={() => void print()}>{t('sheet.print')}</button>
      <button type="button" class="cf-btn cf-btn-ghost" onclick={() => void copy()}>{t('pages.copy')}</button>
      <button type="button" class="cf-btn cf-btn-ghost danger-text" onclick={() => void remove()}>{t('pages.delete')}</button>
    </div>
  {/if}
</article>
