<script lang="ts">
  // A video inside the lesson. Two kinds:
  // - a clip that ships with the app (`src`), which can stop at set moments and ask a question
  //   (questions with `at`, in seconds). The answers count like any lesson question.
  // - a YouTube link (`url`). A link that does not lead to a real video (YouTube serves its small
  //   placeholder thumbnail for unknown ids) hides the block instead of showing a broken player.
  import { tick, untrack } from 'svelte';
  import type { Block, BlockContext, Question } from '../../core/types.ts';
  import { videoIdOf, youtubeEmbedUrl, youtubeSearchUrl, youtubeThumbnailUrl } from '../../core/youtube.ts';
  import { captionSource, checkpointsOf, clipSource, clock, posterSource, endCheckpoint, passedCheckpoint, resumeTime, RATES, type Checkpoint } from '../../core/videoCheckpoints.ts';
  import { cueAt, parseVtt, type Cue } from '../../core/vtt.ts';
  import { canSaveClips, clipFiles, isSaved, removeClip, saveClip, streamSource } from '../../core/offlineVideo.ts';
  import { getBlockRenderer } from '../registry.ts';
  import NavIcon from '../../ui/NavIcon.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { block, ctx }: { block: Block; ctx: BlockContext } = $props();

  const title = $derived(typeof block.title === 'string' && block.title.trim() !== '' ? block.title : '');
  let online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);

  // ---------- a clip with question stops ----------

  const clip = $derived(clipSource(block.src));
  const poster = $derived(posterSource(block.poster) ?? undefined);
  const checkpoints = $derived(checkpointsOf(Array.isArray(block.questions) ? (block.questions as Question[]) : []));
  const Quiz = getBlockRenderer('quiz');

  let video = $state<HTMLVideoElement>();
  let card = $state<HTMLElement>();
  let open = $state<number | null>(null);
  let failed = $state(false);
  // A speed or subtitle choice made here is kept for every clip.
  let chosenRate = $state<number | null>(null);
  const rate = $derived(chosenRate ?? ctx.videoRate ?? 1);
  const captions = $derived(captionSource(block.captions));
  let chosenSubs = $state<boolean | null>(null);
  const subsOn = $derived(chosenSubs ?? ctx.videoCaptions === true);
  let track = $state<HTMLTrackElement>();
  let now = $state(0);
  let duration = $state(0);
  let autoplayed = false;
  // Where playback was at the last reading, to spot a stop being passed.
  let last = 0;
  let frame = 0;

  // Where the clip was left, saved per block so it picks up there next time (on any device).
  const saved = $derived(ctx.getVideoSpot?.(block.id));
  let endedNow = $state(false);
  const watched = $derived(endedNow || saved?.watched === true);
  let resumedAt = $state(0);
  let pending = 0;
  let pos = 0;
  let savedPos = -1;
  let played = false;
  let lastSave = 0;
  const SAVE_EVERY = 15_000;
  const REPLAY = 15;

  function save(force = false) {
    if (!ctx.saveVideoSpot || !clip || !played) return;
    if (!force && Math.abs(pos - savedPos) < 1) return;
    savedPos = pos;
    lastSave = Date.now();
    ctx.saveVideoSpot(block.id, pos, watched);
  }

  function restore() {
    const el = video;
    if (!el || !saved || el.currentTime > 0.5) return;
    const from = resumeTime(saved.time, el.duration);
    if (from <= 0) return;
    pending = from;
    el.currentTime = from;
    last = from;
    pos = from;
    resumedAt = from;
  }

  function startOver() {
    const el = video;
    resumedAt = 0;
    pending = 0;
    if (!el) return;
    el.currentTime = 0;
    last = 0;
    pos = 0;
  }

  $effect(() => {
    const leave = () => save();
    const hidden = () => {
      if (document.visibilityState === 'hidden') save();
    };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hidden);
      save();
    };
  });

  const done = (cp: Checkpoint) => cp.questions.every((q) => ctx.getAnswer(q.id)?.correct === true);
  const stopsLeft = $derived(checkpoints.filter((cp) => !done(cp)).length);
  const openStop = $derived(open !== null ? checkpoints[open] : undefined);
  const stopBlock = $derived(
    openStop && open !== null ? { id: `${block.id}-stop-${open}`, type: 'quiz', questions: openStop.questions, checkpoint: true } : undefined
  );
  const stopCtx = $derived({ ...ctx, onSetContinue: resume });

  /** True when playback just passed an open stop (and the video was stopped there). */
  function check(): boolean {
    const el = video;
    if (!el) return false;
    pos = el.currentTime;
    now = pos;
    if (!el.paused && Date.now() - lastSave > SAVE_EVERY) save();
    if (el.paused || open !== null) return false;
    // Dragging the seek bar moves in small steps (Firefox keeps playing meanwhile); that is not
    // playback reaching a stop.
    if (el.seeking) {
      last = el.currentTime;
      return false;
    }
    const at = el.currentTime;
    const cp = passedCheckpoint(checkpoints, last, at, done);
    last = at;
    if (cp) void stopAt(cp);
    return cp !== undefined;
  }

  // Every frame while playing, so the stop lands on the right word. timeupdate (a few times a
  // second) covers a hidden tab, where frames pause but the sound plays on.
  function watch() {
    cancelAnimationFrame(frame);
    const step = () => {
      if (!video || video.paused || check()) return;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  $effect(() => () => cancelAnimationFrame(frame));

  async function stopAt(cp: Checkpoint) {
    const el = video;
    if (!el) return;
    el.pause();
    // A question cannot show over a full-screen video (the iPhone player above all).
    const ios = el as HTMLVideoElement & { webkitDisplayingFullscreen?: boolean; webkitExitFullscreen?: () => void };
    if (ios.webkitDisplayingFullscreen) ios.webkitExitFullscreen?.();
    if (typeof document !== 'undefined' && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    // Nor in a picture-in-picture window, where the question would be out of sight.
    if (typeof document !== 'undefined' && document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => {});
    open = checkpoints.indexOf(cp);
    await tick();
    card?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    card?.focus({ preventScroll: true });
  }

  function resume() {
    open = null;
    const el = video;
    if (!el || el.ended) return;
    last = el.currentTime;
    void el.play().catch(() => {});
  }

  /** A stop picked from the list: go to that moment and ask its questions. */
  function jumpTo(index: number) {
    const cp = checkpoints[index];
    const el = video;
    if (!cp || !el) return;
    el.pause();
    if (Number.isFinite(cp.at)) {
      el.currentTime = cp.at;
      last = cp.at;
    }
    void stopAt(cp);
  }

  /** Back a few sentences before the open stop, then the same question comes up again. */
  function replay() {
    const cp = openStop;
    const el = video;
    if (!cp || !el) return;
    const end = Number.isFinite(cp.at) ? cp.at : el.duration;
    const from = Math.max(0, end - REPLAY);
    open = null;
    el.currentTime = from;
    last = from;
    pos = from;
    now = from;
    void el.play().catch(() => {});
  }

  /** Where a moment sits on the strip under the clip, in percent. */
  const along = (at: number) => (duration > 0 ? Math.min(100, Math.max(0, ((Number.isFinite(at) ? at : duration) / duration) * 100)) : 0);

  function ended() {
    const el = video;
    if (!el) return;
    endedNow = true;
    pos = el.duration;
    save(true);
    const cp = endCheckpoint(checkpoints, el.duration, done);
    if (cp) void stopAt(cp);
  }

  function nextRate() {
    const next = RATES[(RATES.indexOf(rate as (typeof RATES)[number]) + 1) % RATES.length] ?? 1;
    chosenRate = next;
    if (video) video.playbackRate = next;
    ctx.setVideoPrefs?.({ videoRate: next });
  }

  function toggleSubs() {
    chosenSubs = !subsOn;
    ctx.setVideoPrefs?.({ videoCaptions: chosenSubs });
  }

  $effect(() => {
    const on = subsOn;
    const el = track;
    if (!el) return;
    const show = () => {
      if (el.track) el.track.mode = on ? 'showing' : 'hidden';
    };
    show();
    // The mode can only be set for sure once the file has loaded.
    el.addEventListener('load', show);
    return () => el.removeEventListener('load', show);
  });

  // ---------- kept for offline use ----------

  // Only clips that ship with the app; a clip from another site is that site's to keep.
  const files = $derived(clip && !/^https:/i.test(clip) ? clipFiles(clip, poster, captions) : []);
  let keep = $state<'unknown' | 'no' | 'saving' | 'yes' | 'failed'>('unknown');
  // The address the video plays from: a saved clip through the service worker (it answers from
  // the cache), any other straight from the network. Chosen once per clip, before it loads, so
  // saving or removing it later never reloads a clip that is playing.
  let source = $state<{ clip: string; url: string } | null>(null);
  const playFrom = $derived(source && source.clip === clip ? source.url : undefined);

  $effect(() => {
    const list = files;
    const c = clip;
    keep = 'unknown';
    if (!c) return;
    const choose = (url: string) => {
      if (untrack(() => source?.clip) !== c) source = { clip: c, url };
    };
    if (list.length === 0 || !canSaveClips()) {
      choose(c);
      return;
    }
    let live = true;
    void isSaved(list, document.baseURI)
      .then((yes) => {
        if (!live) return;
        keep = yes ? 'yes' : 'no';
        choose(yes ? c : streamSource(c));
      })
      .catch(() => {
        if (live) choose(streamSource(c));
      });
    return () => {
      live = false;
    };
  });

  async function toggleKeep() {
    if (keep === 'saving') return;
    if (keep === 'yes') {
      await removeClip(files, document.baseURI).catch(() => {});
      keep = 'no';
      return;
    }
    keep = 'saving';
    try {
      await saveClip(files, document.baseURI);
      keep = 'yes';
    } catch {
      keep = 'failed';
    }
  }

  // ---------- the transcript ----------

  let lines = $state<Cue[] | null>(null);
  let linesFailed = $state(false);
  let transcriptBox = $state<HTMLElement>();
  const current = $derived(lines ? cueAt(lines, now) : -1);

  async function loadTranscript() {
    if (lines || !captions) return;
    linesFailed = false;
    try {
      const res = await fetch(captions);
      if (!res.ok) throw new Error(String(res.status));
      lines = parseVtt(await res.text());
    } catch {
      linesFailed = true;
    }
  }

  function playLine(cue: Cue) {
    const el = video;
    if (!el) return;
    open = null;
    el.currentTime = cue.start;
    last = cue.start;
    pos = cue.start;
    now = cue.start;
    void el.play().catch(() => {});
  }

  // Keeps the spoken line in view inside the transcript box, without moving the page.
  $effect(() => {
    const i = current;
    const box = transcriptBox;
    if (i < 0 || !box) return;
    const row = box.querySelector<HTMLElement>(`[data-cue="${i}"]`);
    if (!row) return;
    const top = row.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + row.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3), behavior: 'smooth' });
    }
  });

  const rateLabel = (r: number) => t('video.rate', { rate: String(r).replace('.', t('video.decimal')) });

  // ---------- a YouTube link ----------

  // A link saved for this block earlier still wins over the course file.
  const override = $derived(ctx.getVideoOverride(block.id));
  const videoId = $derived(clip ? null : videoIdOf(override ?? block.url));
  let missing = $state(false);

  $effect(() => {
    const id = videoId;
    missing = false;
    if (!id || typeof Image === 'undefined') return;
    const probe = new Image();
    probe.onload = () => {
      // Unknown ids get a 120 x 90 placeholder; real videos have a 320 x 180 thumbnail.
      if (probe.naturalWidth > 0 && probe.naturalWidth <= 120) missing = true;
    };
    probe.src = youtubeThumbnailUrl(id);
  });

  // With no working link, point the learner at a YouTube search instead of showing nothing.
  const searchQuery = $derived(
    typeof block.searchTerm === 'string' && block.searchTerm.trim() !== '' ? block.searchTerm.trim() : title,
  );
</script>

<svelte:window ononline={() => (online = true)} onoffline={() => (online = false)} />

{#if clip}
  <section class="block video clip" aria-label={title || t('video.clip')}>
    {#if title}<h2 class="video-title">{title}</h2>{/if}
    <div class="video-frame">
      <!-- Clips without a subtitle file have their text in the blocks around them. -->
      <!-- svelte-ignore a11y_media_has_caption -->
      <video
        bind:this={video}
        src={playFrom}
        {poster}
        controls
        playsinline
        preload="metadata"
        onplay={() => {
          // Some phones ignore a jump made before the first play; make it again.
          if (video && pending > 0 && video.currentTime < pending - 1) {
            video.currentTime = pending;
            last = pending;
          }
          pending = 0;
          played = true;
          open = null;
          if (video) video.playbackRate = rate;
          watch();
        }}
        ontimeupdate={check}
        onseeked={() => {
          last = video?.currentTime ?? 0;
          pos = last;
          now = last;
        }}
        onpause={() => save()}
        onloadedmetadata={() => {
          duration = Number.isFinite(video?.duration) ? (video?.duration ?? 0) : 0;
          restore();
        }}
        onended={ended}
        onerror={() => (failed = true)}
        onloadeddata={() => {
          failed = false;
          // The "Autoplay videos" setting; browsers that only allow playing after a tap say no quietly.
          if (ctx.autoplayVideo && !autoplayed && video?.paused && !video.ended) {
            autoplayed = true;
            void video.play().catch(() => {});
          }
        }}
      >
        {#if captions}
          <track bind:this={track} kind="captions" src={captions} srclang="en" label={t('video.subtitles')} default={subsOn} />
        {/if}
      </video>
      {#if failed}
        <p class="video-offline">{online ? t('video.failed') : t('video.offline')}</p>
      {/if}
    </div>

    {#if checkpoints.length > 0 && duration > 0}
      <!-- A map of the clip: how far along it is and where the questions come. The list of stops
           below does the same job for screen readers and keyboards. -->
      <div class="clip-map" aria-hidden="true">
        <div class="clip-map-fill" style:width="{along(now)}%"></div>
        {#each checkpoints as cp, i (i)}
          <button type="button" tabindex="-1" class="clip-map-stop" class:done={done(cp)} class:current={open === i} style:left="{along(cp.at)}%" title={Number.isFinite(cp.at) ? clock(cp.at) : t('video.atEnd')} onclick={() => jumpTo(i)}></button>
        {/each}
      </div>
    {/if}

    {#if resumedAt > 0}
      <p class="clip-resume">
        {t('video.resumed', { time: clock(resumedAt) })}
        <button type="button" class="link small" onclick={startOver}>{t('video.startOver')}</button>
      </p>
    {/if}

    <div class="clip-bar">
      {#if checkpoints.length > 0}
        <p class="clip-count">
          {t('video.progress', { done: checkpoints.length - stopsLeft, total: checkpoints.length })}
        </p>
      {/if}
      {#if watched}
        <p class="clip-watched"><NavIcon name="check" size={14} />{t('video.watched')}</p>
      {/if}
      {#if keep !== 'unknown'}
        <button type="button" class="clip-rate clip-keep" class:kept={keep === 'yes'} aria-pressed={keep === 'yes'} disabled={keep === 'saving' || (!online && keep !== 'yes')} onclick={toggleKeep}>
          <NavIcon name={keep === 'yes' ? 'check' : 'import'} size={15} />
          <span>{keep === 'saving' ? t('video.keeping') : keep === 'yes' ? t('video.kept') : keep === 'failed' ? t('video.keepFailed') : t('video.keep')}</span>
        </button>
      {/if}
      {#if captions}
        <button type="button" class="clip-rate clip-subs" aria-pressed={subsOn} onclick={toggleSubs} title={t('video.subtitles')}>
          <span aria-hidden="true">CC</span><span class="sr-only">{t('video.subtitles')}</span>
        </button>
      {/if}
      <button type="button" class="clip-rate" onclick={nextRate} aria-label={t('video.speed', { rate: rateLabel(rate) })}>{rateLabel(rate)}</button>
    </div>

    {#if checkpoints.length > 0}
      <ol class="clip-stops" aria-label={t('video.stops')}>
        {#each checkpoints as cp, i (i)}
          {@const ok = done(cp)}
          <li>
            <button type="button" class="clip-stop-btn" class:done={ok} class:current={open === i} aria-pressed={open === i} onclick={() => jumpTo(i)}>
              <NavIcon name={ok ? 'check' : 'exercise'} size={15} />
              <span>{Number.isFinite(cp.at) ? clock(cp.at) : t('video.atEnd')}</span>
              <span class="sr-only">{ok ? t('video.stopDone') : t('video.stopOpen')}</span>
            </button>
          </li>
        {/each}
      </ol>
    {/if}

    {#if captions}
      <details class="clip-transcript" ontoggle={(e) => (e.currentTarget as HTMLDetailsElement).open && loadTranscript()}>
        <summary>{t('video.transcript')}</summary>
        {#if lines}
          <ol class="clip-lines" bind:this={transcriptBox} aria-label={t('video.transcript')}>
            {#each lines as cue, i (i)}
              <li data-cue={i}>
                <button type="button" class:current={i === current} aria-current={i === current ? 'true' : undefined} onclick={() => playLine(cue)}>
                  <span class="clip-line-time">{clock(cue.start)}</span>
                  <span>{cue.text}</span>
                </button>
              </li>
            {/each}
          </ol>
        {:else if linesFailed}
          <p class="clip-lines-note">{online ? t('video.transcriptFailed') : t('video.offline')}</p>
        {:else}
          <p class="clip-lines-note">{t('video.transcriptLoading')}</p>
        {/if}
      </details>
    {/if}

    {#if openStop && stopBlock && Quiz}
      <div class="clip-question" bind:this={card} tabindex="-1" role="region" aria-label={t('video.pausedAt', { time: Number.isFinite(openStop.at) ? clock(openStop.at) : t('video.atEnd') })}>
        <p class="clip-question-head">
          <NavIcon name="play" size={16} />
          <span>{Number.isFinite(openStop.at) ? t('video.pausedAt', { time: clock(openStop.at) }) : t('video.afterClip')}</span>
          <button type="button" class="link small clip-replay" onclick={replay}>{t('video.replay')}</button>
        </p>
        {#key open}
          <Quiz block={stopBlock} ctx={stopCtx} />
        {/key}
      </div>
    {/if}
  </section>
{:else if videoId && !missing}
  <section class="block video" aria-label={title || t('video.title')}>
    {#if title}<h2 class="video-title">{title}</h2>{/if}
    <div class="video-frame">
      {#if online}
        <iframe
          src={youtubeEmbedUrl(videoId, ctx.autoplayVideo)}
          title={title || t('video.title')}
          loading="lazy"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          referrerpolicy="strict-origin-when-cross-origin"
          allowfullscreen
        ></iframe>
      {:else}
        <p class="video-offline">{t('video.offline')}</p>
      {/if}
    </div>
  </section>
{:else if searchQuery}
  <section class="block video cf-video-search" aria-label={title || t('video.title')}>
    {#if title}<h2 class="video-title">{title}</h2>{/if}
    <p class="cf-video-search-note">{missing ? t('video.gone') : t('video.searchNote')}</p>
    <a class="cf-btn cf-btn-secondary cf-btn-small" href={youtubeSearchUrl(searchQuery)} target="_blank" rel="noopener noreferrer">
      {t('video.search')}
    </a>
  </section>
{/if}
