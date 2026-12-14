// Board sounds: a real piece set down on a wooden board for moves, a capture knock, and the
// pieces being set up for the start and end of a game. Recorded by el_boss on Freesound and
// released under CC0 (see src/assets/sounds/CREDITS.txt). The check and premove sounds are the
// move recording played a little higher. They are decoded once into Web Audio buffers, so a sound
// starts the moment the piece lands. Played while "Sounds" is on in the board settings. If a file
// cannot be loaded, a short made-up knock plays instead.

import { chessPrefs } from './prefs.svelte.ts';
import moveUrl from '../../assets/sounds/move.wav?url';
import captureUrl from '../../assets/sounds/capture.wav?url';
import checkUrl from '../../assets/sounds/check.wav?url';
import premoveUrl from '../../assets/sounds/premove.wav?url';
import notifyUrl from '../../assets/sounds/notify.wav?url';

export type BoardSound = 'move' | 'capture' | 'castle' | 'check' | 'promote' | 'premove';

/** Board sounds follow the board's own switch (on by default, as on the big chess sites), not the
 *  app-wide Sounds setting, which is off by default and is about the study screens. */
const enabled = (): boolean => chessPrefs.sounds;

const URLS = { move: moveUrl, capture: captureUrl, check: checkUrl, premove: premoveUrl, notify: notifyUrl } as const;
type Sample = keyof typeof URLS;

let context: AudioContext | undefined;
const buffers = new Map<Sample, AudioBuffer>();
let loading: Promise<void> | null = null;

function ctx(): AudioContext | undefined {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return undefined;
    context ??= new Ctx();
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return undefined;
  }
}

/** Fetches and decodes the sounds once. Called when the Chess section opens; safe to call again. */
export function loadSounds(): Promise<void> {
  loading ??= (async () => {
    const c = ctx();
    if (!c) return;
    await Promise.all(
      (Object.keys(URLS) as Sample[]).map(async (name) => {
        try {
          const data = await (await fetch(URLS[name])).arrayBuffer();
          buffers.set(name, await c.decodeAudioData(data));
        } catch {
          /* this one falls back to the made-up knock */
        }
      })
    );
  })();
  return loading;
}

// iPhones only let a page make sound after a tap: wake the audio on the first one.
if (typeof window !== 'undefined') {
  const wake = () => {
    window.removeEventListener('pointerdown', wake, true);
    window.removeEventListener('keydown', wake, true);
    const c = ctx();
    if (c) {
      // A silent sound unlocks Safari's audio for later sounds that are not started by a tap.
      const s = c.createBufferSource();
      s.buffer = c.createBuffer(1, 1, 22050);
      s.connect(c.destination);
      s.start();
    }
  };
  window.addEventListener('pointerdown', wake, true);
  window.addEventListener('keydown', wake, true);
}

function sample(name: Sample, at = 0, volume = 1, rate = 1): boolean {
  const c = ctx();
  const buffer = buffers.get(name);
  if (!c || !buffer) return false;
  const src = c.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const gain = c.createGain();
  gain.gain.value = volume;
  src.connect(gain).connect(c.destination);
  src.start(c.currentTime + at);
  return true;
}

/** The made-up knock: a pitch that drops fast. Only used when a recording is missing. */
function knock(at: number, pitch: number, volume: number) {
  const c = ctx();
  if (!c) return;
  const start = c.currentTime + at;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(pitch, start);
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.55, start + 0.07);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.07);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(start + 0.1);
}

function ping(at: number, pitch: number, volume: number, length = 0.16) {
  const c = ctx();
  if (!c) return;
  const start = c.currentTime + at;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.value = pitch;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/** Plays the sound for a move that just landed on a board. */
export function playBoardSound(kind: BoardSound): void {
  if (!enabled()) return;
  void loadSounds();
  try {
    switch (kind) {
      case 'check':
        if (!sample('check', 0, 0.9)) knock(0, 210, 0.2);
        ping(0.02, 880, 0.035);
        break;
      case 'capture':
        if (!sample('capture', 0, 0.9)) knock(0, 330, 0.24);
        break;
      case 'castle':
        // King and rook: two knocks close together.
        if (!sample('move', 0, 0.8)) knock(0, 200, 0.18);
        if (!sample('move', 0.085, 0.7, 1.12)) knock(0.085, 180, 0.16);
        break;
      case 'promote':
        if (!sample('move', 0, 0.8)) knock(0, 200, 0.18);
        ping(0.04, 1046, 0.035);
        break;
      case 'premove':
        if (!sample('premove', 0, 0.45)) knock(0, 240, 0.08);
        break;
      default:
        if (!sample('move', 0, 0.85)) knock(0, 190, 0.2);
    }
  } catch {
    // Sound is a nice-to-have.
  }
}

export function playGameStart(): void {
  if (!enabled()) return;
  void loadSounds().then(() => {
    if (!sample('notify', 0, 0.55)) {
      ping(0, 523, 0.05);
      ping(0.1, 784, 0.05);
    }
  });
}

export function playGameEnd(): void {
  if (!enabled()) return;
  if (!sample('notify', 0, 0.6, 0.84)) {
    ping(0, 784, 0.05, 0.22);
    ping(0.14, 523, 0.05, 0.3);
  }
}

/** A soft tick when your clock runs low. */
export function playLowTime(): void {
  if (!enabled()) return;
  ping(0, 1320, 0.04, 0.08);
  ping(0.16, 1320, 0.04, 0.08);
}
