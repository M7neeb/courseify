// One list of school subjects for the whole app, put together from the timetable, homework, tests and
// marks. "Mathe", "M" and "Mathematik" are the same subject, however each place writes it.

const SAME: readonly (readonly string[])[] = [
  ['Mathematik', 'Mathe', 'M', 'Ma', 'Mat', 'Maths', 'Math', 'Mathematics'],
  ['Deutsch', 'D', 'De', 'German'],
  ['Englisch', 'E', 'En', 'Eng', 'English'],
  ['Französisch', 'F', 'Fr', 'Franz', 'French'],
  ['Spanisch', 'Sp', 'Spa', 'Spanish'],
  ['Latein', 'L', 'La', 'Lat', 'Latin'],
  ['Physik', 'Ph', 'Phy', 'Physics'],
  ['Chemie', 'Ch', 'Che', 'Chemistry'],
  ['Biologie', 'Bio', 'Bi', 'Biology'],
  ['Geschichte', 'Ge', 'Gesch', 'G', 'History'],
  ['Erdkunde', 'Ek', 'Geographie', 'Geografie', 'Geo', 'Geography'],
  ['Politik', 'Pol', 'Po', 'PoWi', 'Sozialkunde', 'Politics'],
  ['Wirtschaft', 'Wi', 'Economics'],
  ['Wirtschafts- und Sozialkunde', 'WiSo', 'Wirtschafts- und Sozialprozesse', 'WuS'],
  ['Religion', 'Reli', 'Rel', 'ER', 'KR'],
  ['Ethik', 'Eth', 'Ethics'],
  ['Philosophie', 'Philo', 'PL', 'Philosophy'],
  ['Kunst', 'Ku', 'Art'],
  ['Musik', 'Mu', 'Music'],
  ['Sport', 'Spo', 'PE'],
  ['Informatik', 'Info', 'Inf', 'IF', 'Computer Science']
];

const tidy = (s: string) => s.toLocaleLowerCase('de').normalize('NFC').replace(/[\s.]+/g, ' ').trim();
const KNOWN = new Map(SAME.flatMap((names) => names.map((n) => [tidy(n), tidy(names[0]!)] as const)));

/** What stands for a subject, however it is written. Empty for no subject. */
export function subjectKey(name: string): string {
  const clean = tidy(name);
  if (KNOWN.has(clean)) return KNOWN.get(clean)!;
  // "Mathe LK" and "Deutsch GK 2" are Mathe and Deutsch; "Lernfeld 1" and "Lernfeld 2" are two subjects.
  return KNOWN.get(clean.replace(/\s+(gk|lk|g|l)?\s*\d*$/, '')) ?? clean;
}

/**
 * The common subject a school's longer name stands for: "Deutsch/Kommunikation" is Deutsch and
 * "Religionslehre" is Religion. For colours and courses only; as subjects they stay what the school calls them.
 */
export function mainSubject(name: string): string {
  const key = subjectKey(name);
  if ([...KNOWN.values()].includes(key)) return key;
  const first = tidy(key.split('/')[0]!);
  return KNOWN.get(first) ?? KNOWN.get(first.replace(/s?lehre$/, '')) ?? KNOWN.get(first.replace(/lehre$/, '')) ?? key;
}

const wordsOf = (text: string) => ` ${tidy(text).replace(/[^\p{L}\p{N}&-]+/gu, ' ')} `;

/** Which of these subjects a title speaks of ("Klausur Mathe LK", "ET FIA24 Müller"), the longest name first. Empty for none. */
export function subjectIn(text: string, subjects: readonly SubjectInfo[]): string {
  const whole = wordsOf(text);
  const plain = text.split(/[^\p{L}\p{N}]+/u);
  let best = { name: '', length: 0 };
  for (const s of subjects) {
    const names = [s.name, ...(SAME.find((group) => tidy(group[0]!) === s.key) ?? [])];
    for (const n of names) {
      // Short forms only count as they are written: "M" and "ET", not the "m" or "et" in a sentence.
      const hit = n.trim().length <= 3 ? plain.includes(n.trim()) : whole.includes(wordsOf(n));
      if (hit && n.length > best.length) best = { name: s.name, length: n.length };
    }
  }
  return best.name;
}

export interface SubjectInfo {
  key: string;
  name: string;
}

/** The subjects behind a list of names, each once and written in its fullest form, by name. */
export function subjectsOf(names: Iterable<string>): SubjectInfo[] {
  const seen = new Map<string, Map<string, number>>();
  for (const raw of names) {
    const name = raw.trim();
    const key = subjectKey(name);
    if (!key) continue;
    const spelled = seen.get(key) ?? new Map<string, number>();
    spelled.set(name, (spelled.get(name) ?? 0) + 1);
    seen.set(key, spelled);
  }
  return [...seen]
    .map(([key, spelled]) => ({ key, name: [...spelled].sort(([a, n], [b, m]) => b.length - a.length || m - n || (a < b ? -1 : 1))[0]![0] }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- the school year ----------

export type Span = 'half' | 'year' | 'all';
export const SPANS: readonly Span[] = ['half', 'year', 'all'];

/** The first day of the half-year or school year that `today` is in: August to January, February to July. */
export function spanStart(span: Span, today: string): string {
  if (span === 'all') return '';
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const august = `${month >= 8 ? year : year - 1}-08-01`;
  return span === 'half' && month >= 2 && month <= 7 ? `${year}-02-01` : august;
}
