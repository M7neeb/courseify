<script lang="ts">
  // One open Blocky world, full screen: the 3D view, the hotbar, the block picker, the menu, and on
  // phones a stick and buttons. Saves every few seconds while something changed, when the app is
  // hidden and when the world closes.
  import { onDestroy, onMount, untrack } from 'svelte';
  import { World } from '../../../core/blocky/world.ts';
  import { findSpawn } from '../../../core/blocky/terrain.ts';
  import { newPlayer, type Player } from '../../../core/blocky/physics.ts';
  import { PLACEABLE, blockDef } from '../../../core/blocky/blocks.ts';
  import { MAX_EDITS, emptyBlocky, upsertWorld, type BlockyWorld } from '../../../core/blocky/save.ts';
  import { arcadeRecord, saveArcade } from '../../play/chessStore.svelte.ts';
  import { drawAtlas, tileStyle } from './atlas.ts';
  import { Input } from './input.ts';
  import type { EditResult, Engine } from './engine.ts';
  import { t } from '../../../i18n/i18n.ts';

  let { world: saved, onclose }: { world: BlockyWorld; onclose: () => void } = $props();

  const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  // The world as it was opened; the game keeps its own copy from here on.
  const start = untrack(() => $state.snapshot(saved)) as BlockyWorld;
  const world = new World(start.seed, start.edits);
  const player: Player = (() => {
    if (start.player) {
      const p = newPlayer(start.player.x, start.player.y, start.player.z);
      Object.assign(p, { yaw: start.player.yaw, pitch: start.player.pitch, flying: start.player.flying });
      return p;
    }
    const [x, y, z] = findSpawn(start.seed);
    const p = newPlayer(x, y, z);
    p.pitch = -0.35;
    return p;
  })();
  const input = new Input();
  const atlasUrl = typeof document === 'undefined' ? '' : drawAtlas().toDataURL();

  let box: HTMLDivElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let engine: Engine | null = null;
  let status = $state<'loading' | 'ready' | 'nogl'>('loading');
  let paused = $state(!phone);
  let picker = $state(false);
  let hotbar = $state<number[]>([...start.hotbar]);
  let slot = $state(start.slot);
  let flying = $state(player.flying);
  let tool = $state<'dig' | 'build'>('build');
  let edits = $state(world.edits.size);
  let note = $state('');
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  let lastSaved = '';
  let saveTimer: ReturnType<typeof setInterval> | undefined;
  let resize: ResizeObserver | undefined;
  let leaving = false;

  const icon = (id: number) => tileStyle(atlasUrl, blockDef(id).tiles[1]);
  const blockName = (id: number) => t('blocky.block.' + blockDef(id).key);

  function say(text: string) {
    note = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => (note = ''), 2200);
  }

  // ---------- saving ----------
  function current(): BlockyWorld {
    const r = (n: number) => Math.round(n * 1000) / 1000;
    return {
      ...start,
      edits: Object.fromEntries(world.edits),
      player: { x: r(player.x), y: r(player.y), z: r(player.z), yaw: r(player.yaw), pitch: r(player.pitch), flying: player.flying },
      hotbar: [...hotbar],
      slot,
      at: new Date().toISOString()
    };
  }
  /** What a save would change; equal strings mean nothing to save. */
  const fingerprint = () => `${world.edits.size}|${edits}|${Math.round(player.x * 4)},${Math.round(player.y * 4)},${Math.round(player.z * 4)}|${Math.round(player.yaw * 20)},${Math.round(player.pitch * 20)}|${hotbar.join(',')}|${slot}|${player.flying}`;

  async function save(force = false) {
    const fp = fingerprint();
    if (!force && fp === lastSaved) return;
    lastSaved = fp;
    const r = arcadeRecord().blocky ?? emptyBlocky();
    // A world deleted on another screen in the meantime stays deleted.
    if (r.deleted.includes(start.id)) return;
    await saveArcade({ ...arcadeRecord(), blocky: upsertWorld(r, current()) });
  }

  // ---------- acting ----------
  function report(r: EditResult) {
    if (r === 'ok') edits++;
    else if (r === 'fixed') say(t('blocky.cantDig'));
    else if (r === 'player') say(t('blocky.cantPlace'));
    else if (r === 'full') say(t('blocky.tooMany'));
  }
  const dig = () => engine && report(engine.dig());
  const build = () => engine && report(engine.place(hotbar[slot]!));

  function takeAimed() {
    const id = engine?.aimedBlock();
    if (id == null || !PLACEABLE.includes(id)) return;
    const at = hotbar.indexOf(id);
    if (at >= 0) slot = at;
    else hotbar[slot] = id;
  }

  function toggleFly() {
    player.flying = !player.flying;
    player.vy = 0;
    flying = player.flying;
  }

  function choose(id: number) {
    hotbar[slot] = id;
    closePicker();
  }

  // ---------- pause, picker, pointer lock ----------
  /** True while playing without a captured mouse (the browser refused it): look with the arrow keys. */
  let free = false;
  function lock() {
    if (phone || !canvas) return;
    try {
      const p = canvas.requestPointerLock() as unknown;
      if (p instanceof Promise) p.catch(playFree);
    } catch {
      playFree();
    }
  }
  function playFree() {
    if (document.pointerLockElement === canvas) return;
    free = true;
    paused = false;
    picker = false;
    engine?.start();
  }
  function resume() {
    picker = false;
    if (phone) {
      paused = false;
      engine?.start();
    } else lock();
  }
  function pause() {
    input.clear();
    paused = true;
    engine?.stop();
    if (document.pointerLockElement) document.exitPointerLock();
    void save();
  }
  function openPicker() {
    picker = true;
    input.clear();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function closePicker() {
    picker = false;
    if (!phone && !free) lock();
  }
  function onLockChange() {
    const locked = document.pointerLockElement === canvas;
    if (locked) {
      free = false;
      paused = false;
      picker = false;
      engine?.start();
    } else if (!picker && !leaving && !free) {
      paused = true;
      input.clear();
      engine?.stop();
      void save();
    }
  }

  async function leave() {
    leaving = true;
    engine?.stop();
    if (document.pointerLockElement) document.exitPointerLock();
    await save(true);
    onclose();
  }

  // ---------- keys and mouse ----------
  let lastSpace = 0;
  const playing = () => status === 'ready' && !paused && !picker;

  function onKeyDown(e: KeyboardEvent) {
    if (status !== 'ready') return;
    if (e.code === 'KeyE' && !paused) {
      e.preventDefault();
      if (picker) closePicker();
      else openPicker();
      return;
    }
    if (e.code === 'Escape' && picker) {
      closePicker();
      return;
    }
    if (!playing()) return;
    if (e.code === 'Escape' && free) {
      free = false;
      pause();
      return;
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'Space' && !e.repeat) {
      const now = performance.now();
      if (now - lastSpace < 300) {
        toggleFly();
        lastSpace = 0;
      } else lastSpace = now;
    }
    if (e.code === 'KeyF' && !e.repeat) toggleFly();
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit) slot = Number(digit[1]) - 1;
    input.key(e.code, true);
  }
  function onKeyUp(e: KeyboardEvent) {
    input.key(e.code, false);
  }
  function onMouseMove(e: MouseEvent) {
    if (document.pointerLockElement === canvas) input.mouse(e.movementX, e.movementY);
  }
  function onMouseDown(e: MouseEvent) {
    if (phone) return;
    if (document.pointerLockElement !== canvas && !(free && playing())) return;
    e.preventDefault();
    if (e.button === 0) dig();
    else if (e.button === 2) build();
    else if (e.button === 1) takeAimed();
  }
  function onWheel(e: WheelEvent) {
    if (!playing()) return;
    e.preventDefault();
    slot = (slot + (e.deltaY > 0 ? 1 : 8)) % 9;
  }

  // ---------- touch ----------
  let lookId: number | null = null;
  let lookX = 0;
  let lookY = 0;
  let lookMoved = 0;
  let lookAt = 0;
  function lookDown(e: PointerEvent) {
    if (!phone || lookId !== null || !playing()) return;
    lookId = e.pointerId;
    lookX = e.clientX;
    lookY = e.clientY;
    lookMoved = 0;
    lookAt = performance.now();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  }
  function lookMove(e: PointerEvent) {
    if (e.pointerId !== lookId) return;
    const dx = e.clientX - lookX;
    const dy = e.clientY - lookY;
    lookX = e.clientX;
    lookY = e.clientY;
    lookMoved += Math.abs(dx) + Math.abs(dy);
    input.touchLook(dx, dy);
  }
  function lookUp(e: PointerEvent) {
    if (e.pointerId !== lookId) return;
    lookId = null;
    // A short tap that hardly moved is a dig or a build.
    if (e.type === 'pointerup' && lookMoved < 12 && performance.now() - lookAt < 350) {
      if (tool === 'dig') dig();
      else build();
    }
  }

  let stickId: number | null = null;
  let stickCx = 0;
  let stickCy = 0;
  let knob = $state({ x: 0, y: 0, on: false, cx: 0, cy: 0 });
  const STICK = 48;
  function stickDown(e: PointerEvent) {
    if (stickId !== null || !playing()) return;
    stickId = e.pointerId;
    const r = (e.currentTarget as Element).getBoundingClientRect();
    stickCx = e.clientX;
    stickCy = e.clientY;
    knob = { x: 0, y: 0, on: true, cx: e.clientX - r.left, cy: e.clientY - r.top };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  }
  function stickMove(e: PointerEvent) {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - stickCx;
    let dy = e.clientY - stickCy;
    const len = Math.hypot(dx, dy);
    if (len > STICK) {
      dx = (dx / len) * STICK;
      dy = (dy / len) * STICK;
    }
    knob = { ...knob, x: dx, y: dy };
    input.stick = { x: dx / STICK, y: -dy / STICK };
  }
  function stickUp(e: PointerEvent) {
    if (e.pointerId !== stickId) return;
    stickId = null;
    knob = { ...knob, x: 0, y: 0, on: false };
    input.stick = { x: 0, y: 0 };
  }
  const hold = (set: (v: boolean) => void) => ({
    onpointerdown: (e: PointerEvent) => {
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      set(true);
    },
    onpointerup: () => set(false),
    onpointercancel: () => set(false),
    onlostpointercapture: () => set(false)
  });
  const jumpHold = hold((v) => (input.jumpHeld = v));
  const downHold = hold((v) => (input.downHeld = v));

  // ---------- life ----------
  function onHide() {
    if (document.visibilityState === 'hidden') {
      input.clear();
      void save();
    }
  }
  function onBlur() {
    input.clear();
  }

  onMount(() => {
    let cancelled = false;
    void (async () => {
      const mod = await import('./engine.ts');
      if (cancelled || !canvas || !box) return;
      if (!mod.canRender()) {
        status = 'nogl';
        return;
      }
      try {
        engine = new mod.Engine(canvas, world, player, input, phone ? 4 : 6, (key) => world.edits.has(key) || world.edits.size < MAX_EDITS);
      } catch {
        status = 'nogl';
        return;
      }
      engine.onFrame = () => {
        flying = player.flying;
      };
      const fit = () => engine?.resize(box!.clientWidth, box!.clientHeight);
      fit();
      resize = new ResizeObserver(fit);
      resize.observe(box);
      engine.warmUp();
      status = 'ready';
      lastSaved = fingerprint();
      if (!paused) engine.start();
    })();

    saveTimer = setInterval(() => void save(), 5000);
    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('pointerlockerror', playFree);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousemove', onMouseMove);
    return () => {
      cancelled = true;
    };
  });

  onDestroy(() => {
    clearInterval(saveTimer);
    clearTimeout(noteTimer);
    resize?.disconnect();
    document.removeEventListener('pointerlockchange', onLockChange);
    document.removeEventListener('pointerlockerror', playFree);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', onHide);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('mousemove', onMouseMove);
    if (document.pointerLockElement) document.exitPointerLock();
    // Leaving through the app's own navigation: the world is still saved.
    if (!leaving) void save();
    engine?.destroy();
    engine = null;
  });
</script>

<div class="cf-bk" class:phone data-testid="blocky-game" data-edits={edits} data-status={status} data-flying={flying}>
  <div class="cf-bk-view" bind:this={box}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <canvas
      bind:this={canvas}
      aria-label={t('blocky.view', { name: start.name })}
      onmousedown={onMouseDown}
      oncontextmenu={(e) => e.preventDefault()}
      onwheel={onWheel}
      onpointerdown={lookDown}
      onpointermove={lookMove}
      onpointerup={lookUp}
      onpointercancel={lookUp}
    ></canvas>
  </div>

  {#if status === 'ready'}
    <div class="cf-bk-cross" aria-hidden="true"></div>

    <div class="cf-bk-top" hidden={paused || picker}>
      <button class="cf-bk-chip" type="button" onclick={pause} data-testid="blocky-menu">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M3 8h10M3 12h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
        {t('blocky.menu')}
      </button>
      {#if phone}
        <button class="cf-bk-chip" type="button" onclick={openPicker}>{t('blocky.blocks')}</button>
      {/if}
    </div>

    <p class="cf-bk-note" role="status" aria-live="polite">{note}</p>

    <div class="cf-bk-hotbar" role="radiogroup" aria-label={t('blocky.hotbar')}>
      {#each hotbar as id, i (i)}
        <button
          class="cf-bk-slot"
          type="button"
          role="radio"
          aria-checked={slot === i}
          aria-label={t('blocky.slot', { n: i + 1, block: blockName(id) })}
          title={blockName(id)}
          onclick={() => (slot = i)}
        >
          <span class="cf-bk-tile" style={icon(id)}></span>
          {#if !phone}<span class="cf-bk-num" aria-hidden="true">{i + 1}</span>{/if}
        </button>
      {/each}
    </div>
    <p class="cf-bk-held" aria-hidden="true">{blockName(hotbar[slot]!)}</p>

    {#if phone}
      <div
        class="cf-bk-stick"
        role="presentation"
        onpointerdown={stickDown}
        onpointermove={stickMove}
        onpointerup={stickUp}
        onpointercancel={stickUp}
      >
        {#if knob.on}
          <span class="cf-bk-stick-base" style="left:{knob.cx}px;top:{knob.cy}px"><span class="cf-bk-knob" style="transform:translate({knob.x}px,{knob.y}px)"></span></span>
        {:else}
          <span class="cf-bk-stick-hint" aria-hidden="true"></span>
        {/if}
      </div>
      <div class="cf-bk-pad">
        <button class="cf-bk-btn" type="button" aria-pressed={tool === 'dig'} onclick={() => (tool = tool === 'dig' ? 'build' : 'dig')} data-testid="blocky-tool">
          {tool === 'dig' ? t('blocky.dig') : t('blocky.build')}
        </button>
        <button class="cf-bk-btn" type="button" aria-pressed={flying} onclick={toggleFly}>{t('blocky.fly')}</button>
        {#if flying}<button class="cf-bk-btn" type="button" {...downHold}>{t('blocky.down')}</button>{/if}
        <button class="cf-bk-btn cf-bk-jump" type="button" {...jumpHold}>{flying ? t('blocky.up') : t('blocky.jump')}</button>
      </div>
    {/if}
  {/if}

  {#if status === 'loading'}
    <div class="cf-bk-cover" role="status"><span class="spinner" aria-hidden="true"></span>{t('blocky.loading')}</div>
  {:else if status === 'nogl'}
    <div class="cf-bk-cover">
      <div class="cf-bk-panel">
        <p>{t('blocky.noGl')}</p>
        <button class="btn primary" type="button" onclick={onclose}>{t('blocky.back')}</button>
      </div>
    </div>
  {:else if picker}
    <div class="cf-bk-cover">
      <div class="cf-bk-panel cf-bk-picker" role="dialog" aria-modal="true" aria-labelledby="cf-bk-pick-title">
        <div class="cf-bk-panel-head">
          <h2 id="cf-bk-pick-title">{t('blocky.pickFor', { n: slot + 1 })}</h2>
          <button class="btn" type="button" onclick={closePicker}>{t('blocky.done')}</button>
        </div>
        <div class="cf-bk-grid">
          {#each PLACEABLE as id (id)}
            <button class="cf-bk-pick" type="button" aria-pressed={hotbar[slot] === id} onclick={() => choose(id)}>
              <span class="cf-bk-tile" style={icon(id)}></span>
              <span>{blockName(id)}</span>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {:else if paused}
    <div class="cf-bk-cover cf-bk-dim">
      <div class="cf-bk-panel cf-bk-menu" role="dialog" aria-modal="true" aria-labelledby="cf-bk-menu-title">
        <h2 id="cf-bk-menu-title">{start.name}</h2>
        <button class="btn primary cf-bk-resume" type="button" onclick={resume} data-testid="blocky-resume">{phone ? t('blocky.resume') : t('blocky.clickToPlay')}</button>
        {#if phone}
          <p class="cf-bk-help">{t('blocky.phoneHelp')}</p>
        {:else}
          <dl class="cf-bk-keys">
            {#each ['move', 'look', 'jump', 'fly', 'down', 'dig', 'build', 'take', 'slots', 'blocks', 'menu'] as k (k)}
              <div><dt>{t('blocky.key.' + k)}</dt><dd>{t('blocky.do.' + k)}</dd></div>
            {/each}
          </dl>
        {/if}
        <button class="btn" type="button" onclick={leave} data-testid="blocky-leave">{t('blocky.leave')}</button>
      </div>
    </div>
  {/if}
</div>
