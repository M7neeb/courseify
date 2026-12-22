// The device's voices (Web Speech API), one speaker at a time across the whole app: a tapped word,
// a dialogue and "Read aloud" stop each other.

import { courseVoice, rankVoices, secondVoice } from '../core/say.ts';
import { speechChunks } from '../core/speech.ts';
import { app, getCourse, showToast } from '../core/state.svelte.ts';
import { t } from '../i18n/i18n.ts';

export interface Piece {
  text: string;
  /** 1 is the voice's own speed. */
  rate?: number;
  /** Which speaker of a conversation: each gets a voice, or a pitch, of their own. */
  speaker?: number;
}

export const NORMAL_RATE = 0.92;
export const SLOW_RATE = 0.6;

/** Who is speaking now, and which of their pieces. */
export const voice = $state<{ id: string | null; piece: number }>({ id: null, piece: 0 });

let run = 0;
// Safari drops the end event of an utterance nobody holds on to.
let held: SpeechSynthesisUtterance[] = [];
let told = false;

/** The voice for the language a course teaches, or undefined. */
export function voiceLang(courseId: string): string | undefined {
  return courseVoice(getCourse(courseId))?.lang;
}

/** The same, for words in running text: only when they can be told from the explanation. */
export function inlineVoice(courseId: string): string | undefined {
  const v = courseVoice(getCourse(courseId));
  return v?.inline ? v.lang : undefined;
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** Stops the voice; with an id, only when that one is speaking. */
export function hush(id?: string): void {
  if (id !== undefined && voice.id !== id) return;
  run += 1;
  held = [];
  voice.id = null;
  voice.piece = 0;
  if (canSpeak()) window.speechSynthesis.cancel();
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

/** Says the pieces one after the other. Must start in a tap: phones keep a page silent otherwise. */
export function speak(id: string, lang: string, pieces: readonly Piece[], onDone?: () => void): void {
  if (!canSpeak()) return;
  hush();
  if (pieces.length === 0) return;
  const synth = window.speechSynthesis;
  const voices = rankVoices(synth.getVoices(), lang);
  if (voices.length === 0) noteMissing(lang);
  const first = voices[0];
  const second = first && secondVoice(voices);
  const mine = run;
  voice.id = id;
  held = pieces.map((piece, i) => {
    const u = new SpeechSynthesisUtterance(piece.text);
    u.lang = lang;
    u.rate = piece.rate ?? 1;
    const speaker = piece.speaker ?? 0;
    const other = speaker % 2 === 1 ? second : undefined;
    const chosen = other ?? first;
    if (chosen) u.voice = chosen;
    // With one voice on the device, the pitch tells the speakers apart.
    if (speaker > 0 && !other) u.pitch = speaker % 2 === 1 ? 0.75 : 1.25;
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
export function sayAgainSlower(id: string, lang: string, text: string): void {
  const now = Date.now();
  const slow = last.key === text && now - last.at < 8000 && !last.slow;
  last = { key: text, slow, at: now };
  speak(id, lang, speechChunks(text).map((chunk) => ({ text: chunk, rate: slow ? SLOW_RATE : NORMAL_RATE })));
}
