// Irregular English verbs for the drills, the most common ones first.

import type { Level } from './drills.ts';
import { normalizeText } from './grade.ts';

export interface Verb {
  id: string;
  /** What is asked: the base form. */
  base: string;
  /** Forms that count; the first one is shown. */
  past: readonly string[];
  participle: readonly string[];
  de: string;
}

type Row = readonly [base: string, past: readonly string[], participle: readonly string[], de: string];

const VERBS: Record<Level, readonly Row[]> = {
  1: [
    ['be', ['was', 'were'], ['been'], 'sein'],
    ['have', ['had'], ['had'], 'haben'],
    ['do', ['did'], ['done'], 'tun, machen'],
    ['go', ['went'], ['gone'], 'gehen, fahren'],
    ['get', ['got'], ['got', 'gotten'], 'bekommen'],
    ['make', ['made'], ['made'], 'machen, herstellen'],
    ['say', ['said'], ['said'], 'sagen'],
    ['see', ['saw'], ['seen'], 'sehen'],
    ['come', ['came'], ['come'], 'kommen'],
    ['take', ['took'], ['taken'], 'nehmen'],
    ['know', ['knew'], ['known'], 'wissen, kennen'],
    ['think', ['thought'], ['thought'], 'denken'],
    ['give', ['gave'], ['given'], 'geben'],
    ['find', ['found'], ['found'], 'finden'],
    ['tell', ['told'], ['told'], 'erzählen'],
    ['eat', ['ate'], ['eaten'], 'essen'],
    ['drink', ['drank'], ['drunk'], 'trinken'],
    ['write', ['wrote'], ['written'], 'schreiben'],
    ['read', ['read'], ['read'], 'lesen'],
    ['buy', ['bought'], ['bought'], 'kaufen'],
    ['sleep', ['slept'], ['slept'], 'schlafen'],
    ['run', ['ran'], ['run'], 'rennen'],
    ['meet', ['met'], ['met'], 'treffen'],
    ['speak', ['spoke'], ['spoken'], 'sprechen'],
    ['sit', ['sat'], ['sat'], 'sitzen']
  ],
  2: [
    ['become', ['became'], ['become'], 'werden'],
    ['begin', ['began'], ['begun'], 'anfangen'],
    ['bring', ['brought'], ['brought'], 'bringen'],
    ['build', ['built'], ['built'], 'bauen'],
    ['break', ['broke'], ['broken'], 'kaputt machen, brechen'],
    ['catch', ['caught'], ['caught'], 'fangen'],
    ['choose', ['chose'], ['chosen'], 'auswählen'],
    ['cost', ['cost'], ['cost'], 'kosten'],
    ['cut', ['cut'], ['cut'], 'schneiden'],
    ['drive', ['drove'], ['driven'], 'Auto fahren'],
    ['fall', ['fell'], ['fallen'], 'fallen'],
    ['feel', ['felt'], ['felt'], 'fühlen'],
    ['fly', ['flew'], ['flown'], 'fliegen'],
    ['forget', ['forgot'], ['forgotten'], 'vergessen'],
    ['grow', ['grew'], ['grown'], 'wachsen'],
    ['hear', ['heard'], ['heard'], 'hören'],
    ['hold', ['held'], ['held'], 'halten'],
    ['keep', ['kept'], ['kept'], 'behalten'],
    ['leave', ['left'], ['left'], 'verlassen, weggehen'],
    ['lose', ['lost'], ['lost'], 'verlieren'],
    ['pay', ['paid'], ['paid'], 'bezahlen'],
    ['put', ['put'], ['put'], 'legen, stellen'],
    ['send', ['sent'], ['sent'], 'schicken'],
    ['teach', ['taught'], ['taught'], 'unterrichten'],
    ['understand', ['understood'], ['understood'], 'verstehen'],
    ['win', ['won'], ['won'], 'gewinnen'],
    ['wear', ['wore'], ['worn'], 'Kleidung tragen']
  ],
  3: [
    ['beat', ['beat'], ['beaten'], 'schlagen'],
    ['bite', ['bit'], ['bitten'], 'beißen'],
    ['blow', ['blew'], ['blown'], 'wehen, blasen'],
    ['deal', ['dealt'], ['dealt'], 'sich befassen, handeln'],
    ['draw', ['drew'], ['drawn'], 'zeichnen'],
    ['fight', ['fought'], ['fought'], 'kämpfen'],
    ['forbid', ['forbade'], ['forbidden'], 'verbieten'],
    ['freeze', ['froze'], ['frozen'], 'frieren'],
    ['hide', ['hid'], ['hidden'], 'verstecken'],
    ['hurt', ['hurt'], ['hurt'], 'wehtun, verletzen'],
    ['lay', ['laid'], ['laid'], 'hinlegen'],
    ['lead', ['led'], ['led'], 'führen'],
    ['lend', ['lent'], ['lent'], 'verleihen'],
    ['lie', ['lay'], ['lain'], 'liegen'],
    ['mean', ['meant'], ['meant'], 'bedeuten, meinen'],
    ['ride', ['rode'], ['ridden'], 'reiten, Rad fahren'],
    ['ring', ['rang'], ['rung'], 'klingeln'],
    ['rise', ['rose'], ['risen'], 'steigen, aufgehen'],
    ['seek', ['sought'], ['sought'], 'suchen, anstreben'],
    ['shake', ['shook'], ['shaken'], 'schütteln'],
    ['shut', ['shut'], ['shut'], 'schließen'],
    ['sink', ['sank'], ['sunk'], 'sinken'],
    ['steal', ['stole'], ['stolen'], 'stehlen'],
    ['swear', ['swore'], ['sworn'], 'schwören, fluchen'],
    ['swim', ['swam'], ['swum'], 'schwimmen'],
    ['throw', ['threw'], ['thrown'], 'werfen'],
    ['wake', ['woke'], ['woken'], 'aufwachen']
  ]
};

export const verbsOf = (level: Level): Verb[] => VERBS[level].map(([base, past, participle, de]) => ({ id: `verb-${base}`, base, past, participle, de }));

/** Which of the two forms are right. "was/were" counts like "was". */
export function checkVerb(verb: Verb, past: string, participle: string): { past: boolean; participle: boolean } {
  const fits = (typed: string, forms: readonly string[]) => {
    const parts = typed.split(/[/,]|\bor\b/).map(normalizeText).filter(Boolean);
    return parts.length > 0 && parts.every((p) => forms.includes(p));
  };
  return { past: fits(past, verb.past), participle: fits(participle, verb.participle) };
}
