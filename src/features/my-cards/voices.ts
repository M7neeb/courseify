// The languages a deck can be spoken in, and which of its sides is the foreign one.

import { app } from '../../core/state.svelte.ts';
import { plainText } from '../../core/search.ts';
import type { OwnCard } from '../../core/types.ts';

export const VOICES = ['en-GB', 'en-US', 'de-DE', 'fr-FR', 'es-ES', 'it-IT', 'nl-NL', 'pl-PL', 'pt-PT', 'tr-TR', 'ru-RU', 'ar-SA', 'ur-PK'];

export const voiceName = (code: string): string => new Intl.DisplayNames([app.settings.uiLanguage], { type: 'language', languageDisplay: 'standard' }).of(code) ?? code;

/** With both sides spoken, the one that is not the learner's own language. */
export function spokenSide(cards: readonly Pick<OwnCard, 'voice' | 'backVoice'>[]): 'front' | 'back' | null {
  const [first] = cards;
  if (!first?.voice) return first?.backVoice ? 'back' : null;
  return first.backVoice && first.voice.startsWith(app.settings.uiLanguage) ? 'back' : 'front';
}

/** A word or a sentence, not a formula or a paragraph. */
export function canDictate(text: string): boolean {
  const s = plainText(text).trim();
  return s.length > 0 && s.length <= 120 && !/[\n$`]/.test(text.trim());
}
