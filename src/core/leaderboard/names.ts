// Names and bios shown on the public leaderboard. Shared by the app and the server.

export const NAME_MIN = 3;
export const NAME_MAX = 20;
export const BIO_MAX = 160;

export type NameProblem = 'short' | 'long' | 'chars' | 'blocked';

// Checked inside any run of letters, after the spelling tricks are undone.
const INSIDE = [
  'nigg', 'faggot', 'retard', 'tranny', 'hitler', 'cunt', 'whore', 'fuck', 'bitch', 'rapist', 'wichser', 'fotze',
  'hurensohn', 'schlampe', 'neger', 'missgeburt', 'schwuchtel', 'kanake', 'nutte', 'arschloch', 'porn', 'pussy',
  'asshole', 'motherf', 'killyourself', 'bullshit'
];
// Short ones only count as a whole word, so ordinary names that contain them stay allowed.
const WORDS = [
  'fag', 'fags', 'spic', 'kike', 'chink', 'coon', 'nazi', 'nazis', 'heil', 'rape', 'slut', 'dick', 'cock', 'twat',
  'wank', 'spast', 'sieg', 'jap', 'gook', 'anal', 'cum', 'sex', 'shit', 'shitty', 'hure', 'kys', 'penis', 'nigga'
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i', '|': 'l' };

// Each letter may be repeated ("fuuuck"), but a letter the word has twice must be there twice.
const pattern = (w: string) => [...w].map((c) => `${c}+`).join('');
const INSIDE_RE = new RegExp(INSIDE.map(pattern).join('|'));
const WORD_RE = new RegExp(`^(?:${WORDS.map(pattern).join('|')})$`);

function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0-9@$!|]/g, (c) => LEET[c] ?? c);
}

/** True when the text contains a slur or an obscenity, also when spelled with tricks. */
export function isBlocked(text: string): boolean {
  const p = plain(text);
  const words = p.split(/[^a-z]+/).filter(Boolean);
  // Letters run together catch "f.u.c.k" and "n i g g".
  if (INSIDE_RE.test(p.replace(/[^a-z]/g, '')) || words.some((w) => INSIDE_RE.test(w))) return true;
  return words.some((w) => WORD_RE.test(w)) || WORD_RE.test(p.replace(/[^a-z]/g, ''));
}

/** Spaces tidied: no leading, trailing or double spaces. */
export const tidyName = (name: string): string => name.trim().replace(/\s+/g, ' ');

export function nameProblem(raw: string): NameProblem | null {
  const name = tidyName(raw);
  if ([...name].length < NAME_MIN) return 'short';
  if ([...name].length > NAME_MAX) return 'long';
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u.test(name)) return 'chars';
  if (isBlocked(name)) return 'blocked';
  return null;
}

export function bioProblem(raw: string): 'long' | 'blocked' | null {
  const bio = raw.trim();
  if ([...bio].length > BIO_MAX) return 'long';
  return bio && isBlocked(bio) ? 'blocked' : null;
}
