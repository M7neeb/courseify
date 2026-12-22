// Small things every reader needs: plain text out of HTML, and what sounds like a test.

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß' };

export function plain(html: unknown, max = 300): string {
  if (typeof html !== 'string') return '';
  const text = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, code: string) => {
      if (code[0] !== '#') return NAMED[code] ?? all;
      const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** Klausur, Klassenarbeit, Test, exam; not "Testament" or "Hausarbeit". */
export const soundsLikeTest = (title: string): boolean => /(klausur|klassenarbeit|kursarbeit|schulaufgabe|prüfung|\b(vokabel)?test\b|\bexam(s|en)?\b|\b(ka|lk)\b)/i.test(title);

const two = (n: number) => String(n).padStart(2, '0');
export const dayOf = (d: Date): string => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const timeOf = (d: Date): string => `${two(d.getHours())}:${two(d.getMinutes())}`;
