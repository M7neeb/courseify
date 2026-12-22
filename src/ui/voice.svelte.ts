// Everything the app says out loud: the recordings a course came with, and the device's own voices
// (Web Speech API) for the rest. One speaker at a time across the whole app: a tapped word, a
// dialogue and "Read aloud" stop each other.

import { clipKey, speakerKey } from '../core/clips.ts';
import { courseVoice, rankVoices, secondVoice } from '../core/say.ts';
import { speechChunks } from '../core/speech.ts';
import { app, getCourse, showToast } from '../core/state.svelte.ts';
import { storage } from '../core/storage.ts';
import { t } from '../i18n/i18n.ts';

export interface Piece {
  text: string;
  /** 1 is the voice's own speed. */
  rate?: number;
  /** Which speaker of a conversation: each gets a voice, or a pitch, of their own. */
  speaker?: number;
  /** Their name, to find the recording in their own voice. */
  who?: string;
}

export const NORMAL_RATE = 0.92;
export const SLOW_RATE = 0.6;
/** How far a recording is slowed down; below this it starts to sound drawn out. */
const SLOW_CLIP = 0.7;
/** The breath between two people in a conversation, in ms. */
const PAUSE = 350;

/** Who is speaking now, and which of their pieces. */
export const voice = $state<{ id: string | null; piece: number }>({ id: null, piece: 0 });

let run = 0;
// Safari drops the end event of an utterance nobody holds on to.
let held: SpeechSynthesisUtterance[] = [];
let told = false;
let toldAway = false;

/** The voice for the language a course teaches, or undefined. */
export function voiceLang(courseId: string): string | undefined {
  return courseVoice(getCourse(courseId))?.lang;
}

/** The same, for words in running text: only when they can be told from the explanation. */
export function inlineVoice(courseId: string): string | undefined {
  const v = courseVoice(getCourse(courseId));
  return v?.inline ? v.lang : undefined;
}

/** Something can be heard: the device has voices, or a course brought its recordings. */
export function canSpeak(): boolean {
  return deviceSpeaks() || app.clips.size > 0;
}

export function deviceSpeaks(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** Stops the voice; with an id, only when that one is speaking. */
export function hush(id?: string): void {
  if (id !== undefined && voice.id !== id) return;
  run += 1;
  held = [];
  voice.id = null;
  voice.piece = 0;
  stopClip?.();
  player?.pause();
  if (deviceSpeaks()) window.speechSynthesis.cancel();
}

/** The device has voices, but none for this language: say where to get one, once per visit. */
function noteMissing(lang: string): void {
  if (told || window.speechSynthesis.getVoices().length === 0) return;
  told = true;
  let name = lang;
  try {
    name = new Intl.DisplayNames([app.settings.uiLanguage], { type: 'language' }).of(lang.slice(0, 2)) ?? lang;
  } catch {
    /* the code will do */
  }
  showToast(t('say.noVoice', { language: name }));
}

interface Clip {
  courseId: string;
  key: string;
}

/** The recording of a piece, if this device has one: from the open course first, then from any other in that language. */
function clipOf(piece: Piece, lang: string): Clip | undefined {
  const plain = clipKey(piece.text);
  if (!plain) return undefined;
  const keys = piece.who ? [speakerKey(piece.who, piece.text), plain] : [plain];
  const open = 'courseId' in app.route ? app.route.courseId : undefined;
  const courses = [...app.clips.keys()].filter((id) => voiceLang(id) === lang).sort((a, b) => Number(b === open) - Number(a === open));
  for (const courseId of courses) {
    const key = keys.find((k) => app.clips.get(courseId)!.has(k));
    if (key) return { courseId, key };
  }
  return undefined;
}

/** The course has recordings, but on another device: they are too big to sync. Said once per visit. */
function noteAway(): void {
  const open = 'courseId' in app.route ? app.route.courseId : undefined;
  if (toldAway || !open || !getCourse(open)?.clipCount || app.clips.has(open)) return;
  toldAway = true;
  showToast(t('say.notHere'));
}

// One player for everything: a phone lets a page go on playing only through one that a tap started.
let player: HTMLAudioElement | undefined;
let stopClip: (() => void) | undefined;
const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQgAAAAAAAAAAAAAAA==';

/** Plays one recording to its end. False when it could not be played. */
async function playClip(clip: Clip, slow: boolean, mine: number): Promise<boolean> {
  const audio = player!;
  const data = await storage.getClip(clip.courseId, clip.key).catch(() => undefined);
  if (!data || run !== mine) return false;
  const url = URL.createObjectURL(new Blob([data], { type: 'audio/mpeg' }));
  try {
    return await new Promise<boolean>((done) => {
      let playing = false;
      stopClip = () => done(true);
      audio.onplaying = () => (playing = true);
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      // Stopped from outside: a call, headphones pulled out, the controls on the lock screen.
      audio.onpause = () => {
        if (!playing || audio.ended) return;
        if (run === mine) hush();
        done(true);
      };
      audio.src = url;
      audio.defaultPlaybackRate = audio.playbackRate = slow ? SLOW_CLIP : 1;
      audio.play().catch(() => done(run !== mine));
    });
  } finally {
    stopClip = undefined;
    audio.onplaying = audio.onended = audio.onerror = audio.onpause = null;
    URL.revokeObjectURL(url);
  }
}

/** Says one piece with the device's voice, to its end. */
function sayPiece(piece: Piece, lang: string): Promise<void> {
  return new Promise((done) => {
    if (!deviceSpeaks()) return done();
    const u = utterance(piece, lang, rankVoices(window.speechSynthesis.getVoices(), lang));
    u.onend = u.onerror = () => done();
    held = [u];
    window.speechSynthesis.speak(u);
  });
}

async function playAll(pieces: readonly Piece[], clips: readonly (Clip | undefined)[], lang: string, mine: number, onDone?: () => void): Promise<void> {
  for (const [i, piece] of pieces.entries()) {
    if (i > 0) await new Promise((go) => setTimeout(go, PAUSE));
    if (run !== mine) return;
    voice.piece = i;
    const clip = clips[i];
    const heard = clip ? await playClip(clip, (piece.rate ?? 1) < 0.8, mine) : false;
    if (run !== mine) return;
    if (!heard) await sayPiece(piece, lang);
    if (run !== mine) return;
  }
  held = [];
  voice.id = null;
  voice.piece = 0;
  onDone?.();
}

function utterance(piece: Piece, lang: string, voices: SpeechSynthesisVoice[]): SpeechSynthesisUtterance {
  const u = new SpeechSynthesisUtterance(piece.text);
  u.lang = lang;
  u.rate = piece.rate ?? 1;
  const speaker = piece.speaker ?? 0;
  const other = speaker % 2 === 1 && voices[0] ? secondVoice(voices) : undefined;
  const chosen = other ?? voices[0];
  if (chosen) u.voice = chosen;
  // With one voice on the device, the pitch tells the speakers apart.
  if (speaker > 0 && !other) u.pitch = speaker % 2 === 1 ? 0.75 : 1.25;
  return u;
}

/** Says the pieces one after the other. Must start in a tap: phones keep a page silent otherwise. */
export function speak(id: string, lang: string, pieces: readonly Piece[], onDone?: () => void): void {
  if (!canSpeak()) return;
  hush();
  if (pieces.length === 0) return;
  const clips = pieces.map((piece) => clipOf(piece, lang));
  if (clips.some(Boolean)) {
    voice.id = id;
    // Started inside the tap; the recording itself is read from storage a moment later.
    player ??= new Audio();
    player.src = SILENCE;
    player.play().catch(() => {});
    void playAll(pieces, clips, lang, run, onDone);
    return;
  }
  noteAway();
  if (!deviceSpeaks()) return;
  const synth = window.speechSynthesis;
  const voices = rankVoices(synth.getVoices(), lang);
  if (voices.length === 0) noteMissing(lang);
  const mine = run;
  voice.id = id;
  held = pieces.map((piece, i) => {
    const u = utterance(piece, lang, voices);
    u.onstart = () => {
      if (run === mine) voice.piece = i;
    };
    const next = () => {
      if (run !== mine) return;
      if (i < pieces.length - 1) return;
      held = [];
      voice.id = null;
      voice.piece = 0;
      onDone?.();
    };
    u.onend = next;
    // A piece the device can't say must not leave the button on "Stop".
    u.onerror = next;
    return u;
  });
  for (const u of held) synth.speak(u);
}

/** The same thing said again straight away is said slowly, and the time after that at normal speed. */
let last: { key: string; slow: boolean; at: number } = { key: '', slow: false, at: 0 };
export function sayAgainSlower(id: string, lang: string, text: string, who?: string): void {
  const now = Date.now();
  const slow = last.key === text && now - last.at < 8000 && !last.slow;
  last = { key: text, slow, at: now };
  // A recording holds the whole text; the device's voices stop halfway through a long one.
  const chunks = clipOf({ text, who }, lang) ? [text] : speechChunks(text);
  speak(id, lang, chunks.map((chunk) => ({ text: chunk, who, rate: slow ? SLOW_RATE : NORMAL_RATE })));
}
