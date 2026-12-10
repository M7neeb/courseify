<script lang="ts">
  // One open Blocky world, full screen: the 3D view, the hotbar, the block picker (building mode) or the
  // backpack with crafting (survival), health and hunger, beds, and the menu. Played with a keyboard and
  // mouse. Saves every few seconds while something changed, when the app is hidden and when the world closes.
  import { onDestroy, onMount, untrack } from 'svelte';
  import { World } from '../../../core/blocky/world.ts';
  import { findSpawn } from '../../../core/blocky/terrain.ts';
  import { newPlayer, type Player } from '../../../core/blocky/physics.ts';
  import { BED, PLACEABLE, blockDef } from '../../../core/blocky/blocks.ts';
  import { MAX_EDITS, emptyBlocky, newSurvival, upsertWorld, type BlockySurvival, type BlockyWorld, type Feat } from '../../../core/blocky/save.ts';
  import { attackDamage, digTime, dropFor, itemDef, itemName } from '../../../core/blocky/items.ts';
  import { add, move, takeOne, wearOut } from '../../../core/blocky/inventory.ts';
  import { RECIPES, canMake, make, stationsNear, type Recipe, type Station } from '../../../core/blocky/crafting.ts';
  import { MAX_AIR, eat, freshClocks, fullVitals, hurt as hurtBy, land, tick, type DeathCause } from '../../../core/blocky/vitals.ts';
  import { BITE, drops, type Kind } from '../../../core/blocky/creatures.ts';
  import { dayNumber, isNight, nextMorning } from '../../../core/blocky/daylight.ts';
  import { arcadeRecord, saveArcade } from '../../play/chessStore.svelte.ts';
  import { drawAtlas, drawItems, itemStyle, tileStyle } from './atlas.ts';
  import { Input } from './input.ts';
  import type { EditResult, Engine } from './engine.ts';
  import { t } from '../../../i18n/i18n.ts';

  let { world: saved, onclose }: { world: BlockyWorld; onclose: () => void } = $props();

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
  const itemsUrl = typeof document === 'undefined' ? '' : drawItems().toDataURL();

  // Survival only: health, hunger, air and the backpack.
  const sv = $state<BlockySurvival | null>(start.mode === 'survival' ? JSON.parse(JSON.stringify(start.survival ?? newSurvival())) : null);
  const clocks = freshClocks();
  let dead = $state<DeathCause | null>(null);
  let hurt = $state(false);
  let hurtTimer: ReturnType<typeof setTimeout> | undefined;
  let digP = $state(0);
  let near = $state<Set<Station>>(new Set());
  /** The backpack slot picked up to be moved, if any. */
  let moving = $state<number | null>(null);
  let lastLive = 0;
  /** Seconds since the world began, as the engine counts them; kept here for saving and the menu. */
  let time = $state(start.time ?? 0);
  let sleeping = $state(false);
  let sleepTimer: ReturnType<typeof setTimeout> | undefined;
  let glooms = $state(0);
  let mossbacks = $state(0);

  let box: HTMLDivElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let engine: Engine | null = null;
  let status = $state<'loading' | 'ready' | 'nogl'>('loading');
  let paused = $state(true);
  let picker = $state(false);
  let hotbar = $state<number[]>([...start.hotbar]);
  let slot = $state(start.slot);
  let flying = $state(player.flying);
  let edits = $state(world.edits.size);
  let note = $state('');
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  let lastSaved = '';
  let saveTimer: ReturnType<typeof setInterval> | undefined;
  let resize: ResizeObserver | undefined;
  let leaving = false;

  const icon = (id: number) => tileStyle(atlasUrl, blockDef(id).tiles[1]);
  const blockName = (id: number) => t('blocky.block.' + blockDef(id).key);
  const itemIcon = (id: number) => itemStyle(atlasUrl, itemsUrl, id);
  const itemLabel = (id: number) => t(itemName(id));
  const held = () => sv?.slots[slot]?.id ?? null;
  /** What the hotbar shows: blocks in building mode, the first nine backpack slots in survival. */
  const bar = $derived(sv ? sv.slots.slice(0, 9).map((s) => s?.id ?? null) : hotbar);
  const recipes = $derived(sv ? [...RECIPES].sort((a, b) => Number(canMake(sv.slots, b, near)) - Number(canMake(sv.slots, a, near))) : []);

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
      time: Math.round(engine?.time ?? time),
      ...(sv ? { survival: $state.snapshot(sv) as BlockySurvival } : {}),
      at: new Date().toISOString()
    };
  }
  /** What a save would change; equal strings mean nothing to save. */
  const fingerprint = () => `${world.edits.size}|${edits}|${Math.round(player.x * 4)},${Math.round(player.y * 4)},${Math.round(player.z * 4)}|${Math.round(player.yaw * 20)},${Math.round(player.pitch * 20)}|${hotbar.join(',')}|${slot}|${player.flying}|${Math.floor((engine?.time ?? time) / 60)}|${sv ? JSON.stringify(sv) : ''}`;

  async function save(force = false, check = false) {
    // A save while dead would bring the player back on the spot; the last save before it stands.
    if (dead) return;
    const fp = fingerprint();
    if (!force && fp === lastSaved) return;
    lastSaved = fp;
    const r = arcadeRecord().blocky ?? emptyBlocky();
    // A world deleted on another screen in the meantime stays deleted.
    if (r.deleted.includes(start.id)) return;
    await saveArcade({ ...arcadeRecord(), blocky: upsertWorld(r, current()) }, check);
  }

  // ---------- acting ----------
  function report(r: EditResult) {
    if (r === 'ok') edits++;
    else if (r === 'fixed') say(t('blocky.cantDig'));
    else if (r === 'player') say(t('blocky.cantPlace'));
    else if (r === 'full') say(t('blocky.tooMany'));
  }
  // Survival digs by holding (the engine times it); building mode digs on each click.
  const dig = () => !sv && engine && report(engine.dig());
  function build() {
    if (!engine) return;
    if (engine.aimedBlock() === BED && engine.aim) return sleep(engine.aim.x, engine.aim.y, engine.aim.z);
    if (!sv) return report(engine.place(hotbar[slot]!));
    const s = sv.slots[slot];
    if (!s) return;
    const def = itemDef(s.id)!;
    if (def.food) {
      if (eat(sv, def.food)) takeOne(sv.slots, slot);
      else say(t('blocky.notHungry'));
      return;
    }
    if (def.block === undefined) return;
    const r = engine.place(def.block);
    report(r);
    if (r === 'ok') takeOne(sv.slots, slot);
  }

  /** A held dig finished: the drop goes into the backpack and the tool wears. */
  function broke(block: number, x: number, y: number, z: number) {
    if (!sv) return;
    const h = held();
    if (digTime(block, h).drops) {
      const item = dropFor(block, x, y, z, start.seed);
      if (item !== null && add(sv.slots, item, 1) > 0) say(t('blocky.packFull'));
    }
    if (h !== null && itemDef(h)?.tool && wearOut(sv.slots, slot)) say(t('blocky.broke', { item: itemLabel(h) }));
    edits++;
  }

  /** Left click: a creature in the aim is hit; otherwise digging starts. */
  function hit(): boolean {
    if (!engine) return false;
    const h = held();
    if (!engine.attack(attackDamage(h))) return false;
    if (sv && h !== null && itemDef(h)?.tool && wearOut(sv.slots, slot)) say(t('blocky.broke', { item: itemLabel(h) }));
    return true;
  }

  function addFeat(f: Feat) {
    if (!sv || sv.feats.includes(f)) return;
    sv.feats.push(f);
    // Can earn an achievement.
    void save(true, true);
  }

  function defeated(kind: Kind) {
    if (!sv) return;
    let full = false;
    for (const [id, n] of drops(kind, Math.random)) if (add(sv.slots, id, n) > 0) full = true;
    if (full) say(t('blocky.packFull'));
    if (kind === 'gloom') addFeat('gloom');
  }

  function bitten() {
    if (!sv || dead) return;
    const cause = hurtBy(sv, BITE);
    flash();
    if (cause) die(cause);
  }

  /** A bed: sleeps through the night, and in survival becomes the place to start again. */
  function sleep(x: number, y: number, z: number) {
    if (!engine || sleeping) return;
    if (!isNight(engine.time)) {
      if (sv) sv.bed = [x, y, z];
      say(t(sv ? 'blocky.bedSet' : 'blocky.notNight'));
      return;
    }
    if (engine.gloomsNear(8) > 0) {
      say(t('blocky.notSafe'));
      return;
    }
    if (sv) sv.bed = [x, y, z];
    sleeping = true;
    input.clear();
    if (engine) engine.digHeld = false;
    sleepTimer = setTimeout(() => {
      sleeping = false;
      if (!engine) return;
      engine.time = nextMorning(engine.time);
      time = engine.time;
      engine.clearGlooms();
      say(t('blocky.morning', { n: dayNumber(engine.time) }));
      if (sv) addFeat('slept');
      else void save(true);
    }, 1600);
  }

  function flash() {
    hurt = true;
    clearTimeout(hurtTimer);
    hurtTimer = setTimeout(() => (hurt = false), 350);
  }

  /** Once a frame in survival: health, hunger, air, and the dig ring. */
  function live() {
    if (!sv || !engine || dead) return;
    const now = performance.now();
    const dt = lastLive ? Math.min((now - lastLive) / 1000, 0.25) : 0;
    lastLive = now;
    digP = engine.digProgress;
    const m = input.move();
    const before = sv.health;
    const cause = tick(sv, clocks, dt, { underwater: engine.headInWater(), running: m.sprint && (m.forward !== 0 || m.strafe !== 0), jumps: engine.takeJumps() });
    if (sv.health < before) flash();
    if (cause) die(cause);
  }

  function landed(blocks: number) {
    if (!sv || dead) return;
    const before = sv.health;
    const cause = land(sv, blocks);
    if (sv.health < before) flash();
    if (cause) die(cause);
  }

  function die(cause: DeathCause) {
    dead = cause;
    digP = 0;
    input.clear();
    if (engine) {
      engine.digHeld = false;
      engine.stop();
    }
    picker = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Back at the bed, or the start point, with everything carried (a gentle rule for a study app). */
  function startAgain() {
    if (!sv || !engine) return;
    let [x, y, z] = findSpawn(start.seed);
    const bed = sv.bed;
    if (bed && world.get(bed[0], bed[1], bed[2]) === BED) [x, y, z] = [bed[0] + 0.5, bed[1], bed[2] + 0.5];
    else if (bed) {
      delete sv.bed;
      say(t('blocky.bedGone'));
    }
    engine.clearGlooms();
    engine.teleport(x, y, z);
    player.yaw = 0;
    player.pitch = -0.35;
    Object.assign(sv, fullVitals());
    Object.assign(clocks, freshClocks());
    lastLive = 0;
    dead = null;
    void save(true);
    resume();
  }

  // ---------- backpack ----------
  function tapSlot(i: number) {
    if (!sv) return;
    if (moving === null) {
      if (sv.slots[i]) moving = i;
      return;
    }
    move(sv.slots, moving, i);
    moving = null;
  }
  function throwAway() {
    if (!sv || moving === null) return;
    sv.slots[moving] = null;
    moving = null;
  }
  function craft(r: Recipe) {
    if (!sv) return;
    if (!make(sv.slots, r, near)) {
      say(t('blocky.packFull'));
      return;
    }
    if (!sv.made.includes(r.out)) {
      sv.made.push(r.out);
      // The first of a kind can earn an achievement.
      void save(true, true);
    }
  }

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
    if (!canvas) return;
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
    lock();
  }
  function pause() {
    input.clear();
    paused = true;
    engine?.stop();
    if (document.pointerLockElement) document.exitPointerLock();
    void save();
  }
  function openPicker() {
    if (sv) {
      near = stationsNear((x, y, z) => world.get(x, y, z), player.x, player.y + 1, player.z);
      moving = null;
    }
    picker = true;
    input.clear();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function closePicker() {
    picker = false;
    if (!free) lock();
  }
  function onLockChange() {
    const locked = document.pointerLockElement === canvas;
    settled = false;
    if (locked) {
      free = false;
      paused = false;
      picker = false;
      engine?.start();
    } else if (!picker && !leaving && !free && !dead) {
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
  const playing = () => status === 'ready' && !paused && !picker && !dead && !sleeping;

  function onKeyDown(e: KeyboardEvent) {
    if (status !== 'ready') return;
    if (e.code === 'KeyE' && !paused && !dead) {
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
    if (e.code === 'Space' && !e.repeat && !sv) {
      const now = performance.now();
      if (now - lastSpace < 300) {
        toggleFly();
        lastSpace = 0;
      } else lastSpace = now;
    }
    if (e.code === 'KeyF' && !e.repeat && !sv) toggleFly();
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit) slot = Number(digit[1]) - 1;
    input.key(e.code, true);
  }
  function onKeyUp(e: KeyboardEvent) {
    input.key(e.code, false);
  }
  /**
   * Chrome reports the jump to the middle of the screen as the first movement once the mouse is captured,
   * and now and then sends a spike out of nowhere; either would throw the view round. Real moves are far
   * smaller per event. The jump can come just before or just after the capture is announced, so the first
   * captured move after any change is skipped either way (at worst one real, tiny move is lost).
   */
  let settled = false;
  function onMouseMove(e: MouseEvent) {
    if (document.pointerLockElement !== canvas) {
      settled = false;
      return;
    }
    if (!settled) {
      settled = true;
      return;
    }
    if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
    input.mouse(e.movementX, e.movementY);
  }
  function onMouseDown(e: MouseEvent) {
    if (document.pointerLockElement !== canvas && !(free && playing())) return;
    e.preventDefault();
    if (e.button === 0) {
      if (hit()) return;
      if (sv && engine) engine.digHeld = true;
      else dig();
    } else if (e.button === 2) build();
    else if (e.button === 1 && !sv) takeAimed();
  }
  function onMouseUp(e: MouseEvent) {
    if (e.button === 0 && engine) engine.digHeld = false;
  }
  function onWheel(e: WheelEvent) {
    if (!playing()) return;
    e.preventDefault();
    slot = (slot + (e.deltaY > 0 ? 1 : 8)) % 9;
  }

  // ---------- life ----------
  function onHide() {
    if (document.visibilityState === 'hidden') {
      input.clear();
      void save();
    }
  }
  function onBlur() {
    input.clear();
    if (engine) engine.digHeld = false;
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
        engine = new mod.Engine(canvas, world, player, input, 6, (key) => world.edits.has(key) || world.edits.size < MAX_EDITS);
      } catch {
        status = 'nogl';
        return;
      }
      engine.time = time;
      engine.glooms = !!sv;
      engine.onFrame = () => {
        flying = player.flying;
        if (Math.floor(engine!.time) !== Math.floor(time)) time = engine!.time;
        glooms = engine!.count('gloom');
        mossbacks = engine!.count('mossback');
        live();
      };
      engine.onDefeat = defeated;
      engine.onBite = bitten;
      if (sv) {
        engine.digTime = (block) => digTime(block, held()).seconds;
        engine.onBroken = broke;
        engine.onLand = landed;
        engine.onFull = () => say(t('blocky.tooMany'));
      }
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
    document.addEventListener('mouseup', onMouseUp);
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
    document.removeEventListener('mouseup', onMouseUp);
    clearTimeout(hurtTimer);
    clearTimeout(sleepTimer);
    if (document.pointerLockElement) document.exitPointerLock();
    // Leaving through the app's own navigation: the world is still saved.
    if (!leaving) void save();
    engine?.destroy();
    engine = null;
  });
</script>

<div class="cf-bk" class:hurt data-testid="blocky-game" data-edits={edits} data-status={status} data-flying={flying} data-mode={start.mode} data-time={Math.floor(time)} data-glooms={glooms} data-mossbacks={mossbacks}>
  <div class="cf-bk-view" bind:this={box}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <canvas
      bind:this={canvas}
      aria-label={t('blocky.view', { name: start.name })}
      onmousedown={onMouseDown}
      oncontextmenu={(e) => e.preventDefault()}
      onwheel={onWheel}
    ></canvas>
  </div>

  {#if status === 'ready'}
    <div class="cf-bk-cross" aria-hidden="true"></div>
    {#if digP > 0}
      <svg class="cf-bk-ring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" pathLength="100" style="stroke-dasharray:{Math.min(100, digP * 100)} 100" /></svg>
    {/if}

    <div class="cf-bk-top" hidden={paused || picker || !!dead}>
      <button class="cf-bk-chip" type="button" onclick={pause} data-testid="blocky-menu">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M3 8h10M3 12h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
        {t('blocky.menu')}
      </button>
    </div>

    <p class="cf-bk-note" role="status" aria-live="polite">{note}</p>
    {#if sleeping}
      <div class="cf-bk-sleep" role="status">{t('blocky.sleeping')}</div>
    {/if}

    {#if sv}
      <div class="cf-bk-vitals" data-testid="blocky-vitals" data-health={sv.health} data-hunger={sv.hunger}>
        <span class="cf-bk-meter" role="img" aria-label={t('blocky.health', { n: sv.health / 2 })}>
          {#each { length: 10 } as _, i (i)}<i class="cf-bk-pip heart" style="--fill:{Math.max(0, Math.min(2, sv.health - i * 2)) * 50}%"></i>{/each}
        </span>
        <span class="cf-bk-meter food" role="img" aria-label={t('blocky.hunger', { n: sv.hunger / 2 })}>
          {#each { length: 10 } as _, i (i)}<i class="cf-bk-pip food" style="--fill:{Math.max(0, Math.min(2, sv.hunger - (9 - i) * 2)) * 50}%"></i>{/each}
        </span>
        {#if sv.air < MAX_AIR}
          <span class="cf-bk-meter air" role="img" aria-label={t('blocky.air', { n: Math.ceil(sv.air) })}>
            {#each { length: 10 } as _, i (i)}<i class="cf-bk-pip bubble" style="--fill:{sv.air > 9 - i ? 100 : 0}%"></i>{/each}
          </span>
        {/if}
      </div>
    {/if}

    <div class="cf-bk-hotbar" role="radiogroup" aria-label={t('blocky.hotbar')}>
      {#each bar as id, i (i)}
        <button
          class="cf-bk-slot"
          type="button"
          role="radio"
          aria-checked={slot === i}
          aria-label={t('blocky.slot', { n: i + 1, block: id === null ? t('blocky.empty') : itemLabel(id) })}
          title={id === null ? '' : itemLabel(id)}
          onclick={() => (slot = i)}
        >
          {#if id !== null}<span class="cf-bk-tile" style={itemIcon(id)}></span>{/if}
          {#if sv?.slots[i]}
            {@const st = sv.slots[i]}
            {#if st.n > 1}<span class="cf-bk-count" aria-hidden="true">{st.n}</span>{/if}
            {#if st.wear !== undefined && st.wear < itemDef(st.id)!.tool!.wear}<span class="cf-bk-wear" aria-hidden="true" style="--left:{(st.wear / itemDef(st.id)!.tool!.wear) * 100}%"></span>{/if}
          {/if}
          <span class="cf-bk-num" aria-hidden="true">{i + 1}</span>
        </button>
      {/each}
    </div>
    <p class="cf-bk-held" aria-hidden="true">{bar[slot] === null ? '' : itemLabel(bar[slot]!)}</p>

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
  {:else if dead}
    <div class="cf-bk-cover cf-bk-dead">
      <div class="cf-bk-panel cf-bk-menu" role="alertdialog" aria-modal="true" aria-labelledby="cf-bk-dead-title" aria-describedby="cf-bk-dead-text">
        <h2 id="cf-bk-dead-title">{t('blocky.dead')}</h2>
        <p id="cf-bk-dead-text">{t('blocky.dead.' + dead)}</p>
        <button class="btn primary cf-bk-resume" type="button" onclick={startAgain} data-testid="blocky-again">{t('blocky.again')}</button>
        <button class="btn" type="button" onclick={leave}>{t('blocky.leave')}</button>
      </div>
    </div>
  {:else if picker && sv}
    <div class="cf-bk-cover">
      <div class="cf-bk-panel cf-bk-pack" role="dialog" aria-modal="true" aria-labelledby="cf-bk-pack-title" data-testid="blocky-pack">
        <div class="cf-bk-panel-head">
          <h2 id="cf-bk-pack-title">{t('blocky.backpack')}</h2>
          <button class="btn" type="button" onclick={closePicker}>{t('blocky.done')}</button>
        </div>
        <p class="cf-bk-help">{moving === null ? t('blocky.packHelp') : t('blocky.packMove', { item: itemLabel(sv.slots[moving]!.id) })}</p>
        <div class="cf-bk-slots" role="group" aria-label={t('blocky.backpack')}>
          {#each sv.slots as st, i (i)}
            <button
              class="cf-bk-slot"
              class:bar={i < 9}
              type="button"
              aria-pressed={moving === i}
              aria-label={st ? t('blocky.packSlot', { n: i + 1, item: itemLabel(st.id), count: st.n }) : t('blocky.packEmpty', { n: i + 1 })}
              title={st ? itemLabel(st.id) : ''}
              onclick={() => tapSlot(i)}
            >
              {#if st}
                <span class="cf-bk-tile" style={itemIcon(st.id)}></span>
                {#if st.n > 1}<span class="cf-bk-count" aria-hidden="true">{st.n}</span>{/if}
                {#if st.wear !== undefined && st.wear < itemDef(st.id)!.tool!.wear}<span class="cf-bk-wear" aria-hidden="true" style="--left:{(st.wear / itemDef(st.id)!.tool!.wear) * 100}%"></span>{/if}
              {/if}
            </button>
          {/each}
        </div>
        {#if moving !== null}
          <button class="btn cf-bk-throw" type="button" onclick={throwAway}>{t('blocky.throw')}</button>
        {/if}

        <h3>{t('blocky.make')}</h3>
        <p class="cf-bk-help">{near.has('bench') ? (near.has('furnace') ? t('blocky.nearBoth') : t('blocky.nearBench')) : near.has('furnace') ? t('blocky.nearFurnace') : t('blocky.nearNone')}</p>
        <ul class="cf-bk-recipes">
          {#each recipes as r (r.out)}
            {@const ok = canMake(sv.slots, r, near)}
            <li class:ok>
              <span class="cf-bk-tile" style={itemIcon(r.out)}></span>
              <span class="cf-bk-recipe-text">
                <strong>{itemLabel(r.out)}{r.n > 1 ? ` × ${r.n}` : ''}</strong>
                <span>{r.needs.map(([id, n]) => `${n} ${itemLabel(id)}`).join(', ')}{r.at ? ' · ' + t(r.at === 'bench' ? 'blocky.atBench' : 'blocky.atFurnace') : ''}</span>
              </span>
              <button class="btn" class:primary={ok} type="button" disabled={!ok} onclick={() => craft(r)} data-testid={'make-' + r.out}>{t('blocky.makeOne')}</button>
            </li>
          {/each}
        </ul>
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
        <p class="cf-bk-day" data-testid="blocky-day">{t(isNight(time) ? 'blocky.dayNight' : 'blocky.day', { n: dayNumber(time) })}</p>
        <button class="btn primary cf-bk-resume" type="button" onclick={resume} data-testid="blocky-resume">{t('blocky.clickToPlay')}</button>
        <dl class="cf-bk-keys">
          {#each sv ? ['move', 'look', 'jump', 'down', 'hold', 'use', 'slots', 'pack', 'menu'] : ['move', 'look', 'jump', 'fly', 'down', 'dig', 'build', 'take', 'slots', 'blocks', 'menu'] as k (k)}
            <div><dt>{t('blocky.key.' + k)}</dt><dd>{t('blocky.do.' + k)}</dd></div>
          {/each}
        </dl>
        <button class="btn" type="button" onclick={leave} data-testid="blocky-leave">{t('blocky.leave')}</button>
      </div>
    </div>
  {/if}
</div>
