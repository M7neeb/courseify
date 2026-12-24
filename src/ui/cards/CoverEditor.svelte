<script lang="ts">
  // Draw boxes over a picture. Each box becomes a card that asks what is under it. By finger or
  // mouse: pull a box open, move it, pull its corner. By keyboard: arrows move it, with Shift they
  // change its size.
  import { tick } from 'svelte';
  import { MAX_COVERS, MIN_COVER, tidyCover, type CoverBox } from '../../core/cardPictures.ts';
  import { t } from '../../i18n/i18n.ts';
  import RowButton from '../RowButton.svelte';
  import { photoUrl } from '../photos/load.ts';

  let { photo, boxes = $bindable() }: { photo: string; boxes: CoverBox[] } = $props();

  let url = $state('');
  let missing = $state(false);
  let sheet = $state<HTMLElement>();
  let chosen = $state(-1);
  let zoom = $state(false);

  $effect(() => {
    let made: string | null = null;
    let gone = false;
    void photoUrl(photo).then((x) => {
      if (gone) return void (x && URL.revokeObjectURL(x));
      made = x;
      url = x ?? '';
      missing = x === null;
    });
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  });

  /** What the finger is doing: from where, on which box, and how that box was. */
  let drag: { how: 'draw' | 'move' | 'size'; i: number; x: number; y: number; was: CoverBox; id: number } | null = null;

  let view = $state<HTMLElement>();
  /** Fingers on the picture. Two of them move it, and the page, instead of drawing. */
  const fingers = new Map<number, { x: number; y: number }>();

  function letGo() {
    if (drag?.how === 'draw') boxes = boxes.filter((_, k) => k !== drag!.i);
    else if (drag) boxes[drag.i] = drag.was;
    if (drag) chosen = -1;
    drag = null;
  }

  const spot = (e: PointerEvent) => {
    const r = sheet!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  };

  function down(e: PointerEvent) {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size > 1) return letGo();
    if (drag || !sheet || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const at = spot(e);
    const box = (e.target as HTMLElement).closest<HTMLElement>('[data-box]');
    const i = box ? Number(box.dataset.box) : -1;
    if (i >= 0) {
      chosen = i;
      drag = { how: (e.target as HTMLElement).closest('[data-corner]') ? 'size' : 'move', i, ...at, was: { ...boxes[i]! }, id: e.pointerId };
    } else if (boxes.length < MAX_COVERS) {
      const was = { x: at.x, y: at.y, w: 0, h: 0, label: '' };
      boxes = [...boxes, was];
      chosen = boxes.length - 1;
      drag = { how: 'draw', i: chosen, ...at, was, id: e.pointerId };
    }
    sheet.setPointerCapture(e.pointerId);
    // A press on a box would otherwise take the focus away from its name.
    if (i < 0) e.preventDefault();
  }

  function move(e: PointerEvent) {
    const before = fingers.get(e.pointerId);
    if (before) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (before && fingers.size > 1) {
      if (view) view.scrollLeft -= (e.clientX - before.x) / fingers.size;
      window.scrollBy(0, -(e.clientY - before.y) / fingers.size);
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const at = spot(e);
    const { was, i, how } = drag;
    const keep = (n: number) => Math.min(100, Math.max(0, n));
    if (how === 'move') {
      const box = tidyCover({ ...was, x: was.x + at.x - drag.x, y: was.y + at.y - drag.y });
      boxes[i] = { ...was, ...box };
    } else {
      const [x0, y0] = how === 'draw' ? [drag.x, drag.y] : [was.x, was.y];
      const [x, y] = [keep(at.x), keep(at.y)];
      boxes[i] = { ...was, x: Math.min(x0, x), y: Math.min(y0, y), w: Math.abs(x - x0), h: Math.abs(y - y0) };
    }
  }

  function up(e: PointerEvent) {
    fingers.delete(e.pointerId);
    if (!drag || e.pointerId !== drag.id) return;
    const { i, how } = drag;
    drag = null;
    const box = boxes[i]!;
    // A tap on the picture is no box.
    if (how === 'draw' && (box.w < MIN_COVER || box.h < MIN_COVER)) {
      boxes = boxes.filter((_, k) => k !== i);
      chosen = -1;
      return;
    }
    boxes[i] = { ...box, ...tidyCover(box) };
    if (how === 'draw' && e.pointerType === 'mouse') void name(i);
  }

  async function name(i: number) {
    await tick();
    document.getElementById(`${uid}-${i}`)?.focus();
  }

  function put() {
    const n = boxes.length;
    boxes = [...boxes, { ...tidyCover({ x: 40 + (n % 5) * 3, y: 40 + (n % 5) * 3, w: 20, h: 10 }), label: '' }];
    chosen = n;
    void tick().then(() => sheet?.querySelector<HTMLElement>(`[data-box="${n}"]`)?.focus());
  }

  function remove(i: number) {
    boxes = boxes.filter((_, k) => k !== i);
    chosen = -1;
  }

  function onKey(e: KeyboardEvent, i: number) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Delete' || e.key === 'Backspace') remove(i);
    else if (e.key === 'Enter') void name(i);
    else if (step) {
      const box = boxes[i]!;
      const [dx, dy] = step as [number, number];
      boxes[i] = { ...box, ...tidyCover(e.shiftKey ? { ...box, w: box.w + dx, h: box.h + dy } : { ...box, x: box.x + dx, y: box.y + dy }) };
    } else return;
    e.preventDefault();
  }
  const uid = $props.id();
</script>

<div class="cf-covers">
  {#if missing}<p class="muted">{t('photo.missing')}</p>
  {:else if url}
    <p>{t('covers.how')}{#if zoom}{' '}{t('covers.pan')}{/if}</p>
    <div class="cf-covers-view" class:zoom bind:this={view}>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="cf-covers-sheet" bind:this={sheet} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} data-testid="covers-sheet">
        <img src={url} alt={t('card.picture')} draggable="false" />
        {#each boxes as b, i (i)}
          <button type="button" class="cf-spot edit" class:asked={chosen === i} data-box={i} style="left: {b.x}%; top: {b.y}%; width: {b.w}%; height: {b.h}%" aria-label={t('covers.box', { n: i + 1, label: b.label })} onfocus={() => (chosen = i)} onkeydown={(e) => onKey(e, i)}><span>{i + 1}</span>{#if chosen === i}<span class="cf-spot-corner" data-corner aria-hidden="true"></span>{/if}</button>
        {/each}
      </div>
    </div>
    <div class="cf-actions">
      <button type="button" class="cf-btn cf-btn-secondary" aria-pressed={zoom} onclick={() => (zoom = !zoom)}>{t(zoom ? 'covers.smaller' : 'covers.larger')}</button>
      <button type="button" class="cf-btn cf-btn-ghost" disabled={boxes.length >= MAX_COVERS} onclick={put}>{t('covers.add')}</button>
    </div>
    {#if boxes.length > 0}
      <ol class="cf-covers-list">
        {#each boxes as b, i (i)}
          <li class:on={chosen === i}>
            <span class="cf-covers-n" aria-hidden="true">{i + 1}</span>
            <input id="{uid}-{i}" type="text" maxlength="120" autocomplete="off" enterkeyhint="done" placeholder={t('covers.what')} aria-label={t('covers.whatN', { n: i + 1 })} bind:value={b.label} onfocus={() => (chosen = i)} />
            <RowButton icon="trash" label={t('covers.remove', { n: i + 1 })} onclick={() => remove(i)} />
          </li>
        {/each}
      </ol>
    {/if}
  {/if}
</div>
