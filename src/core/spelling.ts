// German for the drills: sentences to set commas in, sentences whose capital letters are missing, and
// words that sound alike. Every task carries the rule it practises.

import type { Level } from './drills.ts';

export type SpellingDrill = 'commas' | 'capitals' | 'wordpairs';
export const SPELLING_DRILLS: readonly SpellingDrill[] = ['commas', 'capitals', 'wordpairs'];

export interface SpellingTask {
  id: string;
  /** The right sentence. For words to choose, with ___ where the word goes. */
  text: string;
  /** Another way to set the commas that counts as well. */
  also?: string;
  /** Words to choose from, the right one first. */
  words?: readonly string[];
  why: string;
}

type Line = readonly [text: string, why: string, more?: string | readonly string[]];

const COMMAS: Record<Level, readonly Line[]> = {
  1: [
    ['Ich bleibe zu Hause, weil ich krank bin.', '„weil“ leitet einen Nebensatz ein, sein Verb steht am Ende.'],
    ['Er sagt, dass er später kommt.', 'Vor dem Nebensatz mit „dass“ steht ein Komma.'],
    ['Wir kaufen Brot, Käse, Tomaten und Milch.', 'In einer Aufzählung steht zwischen den Gliedern ein Komma, vor „und“ keins.'],
    ['Wenn es regnet, nehmen wir den Bus.', 'Der Nebensatz steht vorne und endet mit „regnet“.'],
    ['Das Zimmer ist klein, aber sehr hell.', 'Vor „aber“ steht immer ein Komma.'],
    ['Sie weiß nicht, wann der Zug fährt.', '„wann der Zug fährt“ ist ein Nebensatz.'],
    ['Als ich ankam, war niemand da.', 'Der Nebensatz mit „als“ endet mit „ankam“.'],
    ['Ich rufe dich an, sobald ich fertig bin.', '„sobald“ leitet einen Nebensatz ein.'],
    ['Der Tisch ist nicht rund, sondern eckig.', 'Vor „sondern“ steht immer ein Komma.'],
    ['Mein Vater und meine Mutter arbeiten im Krankenhaus.', 'Ein einziger Hauptsatz: Hier steht kein Komma.'],
    ['Frag ihn, ob er Hilfe braucht.', '„ob“ leitet einen Nebensatz ein.'],
    ['Obwohl er müde war, lernte er weiter.', 'Der Nebensatz steht vorne und endet mit „war“.'],
    ['Das ist der Kollege, der mir geholfen hat.', 'Vor dem Relativsatz steht ein Komma.'],
    ['Anna liest gern, spielt Klavier und geht oft schwimmen.', 'Drei Tätigkeiten in einer Aufzählung: Komma, aber nicht vor „und“.'],
    ['Am Montag fahre ich mit dem Rad zur Schule.', 'Eine Zeitangabe am Anfang wird nicht abgetrennt.']
  ],
  2: [
    ['Das Handy, das auf dem Tisch liegt, gehört mir.', 'Der Relativsatz steckt in der Mitte und braucht zwei Kommas.'],
    ['Er geht früh ins Bett, um morgen fit zu sein.', 'Bei „um … zu“ steht immer ein Komma.'],
    ['Köln, die größte Stadt in NRW, liegt am Rhein.', 'Der Einschub erklärt „Köln“ und bekommt zwei Kommas.'],
    ['Sie ist schneller als ihre Schwester.', 'Nach „als“ folgt kein Satz mit eigenem Verb, also kein Komma.'],
    ['Sie ist schneller, als ich gedacht habe.', 'Nach „als“ folgt ein ganzer Satz mit Verb, also ein Komma.'],
    ['Statt zu warten, ging er einfach los.', 'Bei „statt … zu“ steht immer ein Komma.'],
    ['Ich hoffe, dass du kommst, weil ich deine Hilfe brauche.', 'Zwei Nebensätze hintereinander, jeder wird abgetrennt.'],
    ['Nachdem wir gegessen hatten, spülten wir das Geschirr.', 'Der Nebensatz endet mit „hatten“.'],
    ['Die Kollegin, mit der ich arbeite, kommt aus Polen.', 'Der Relativsatz fängt schon mit „mit“ an, davor steht das erste Komma.'],
    ['Nach einer langen Besprechung am Nachmittag gingen alle nach Hause.', 'Auch eine lange Angabe am Anfang wird nicht abgetrennt.'],
    ['Ja, das habe ich verstanden.', 'Nach „ja“ und „nein“ als Antwort steht ein Komma.'],
    ['Herr Kaya, könnten Sie mir bitte helfen?', 'Eine Anrede wird abgetrennt.'],
    ['Er versprach, die Rechnung noch heute zu bezahlen.', 'Zum Infinitiv mit „zu“ kommt noch etwas dazu, also ein Komma.'],
    ['Je länger ich übe, desto sicherer werde ich.', 'Bei „je … desto“ steht vor „desto“ ein Komma.'],
    ['Der Drucker funktioniert nicht, obwohl er neu ist.', '„obwohl“ leitet einen Nebensatz ein.']
  ],
  3: [
    ['Der Schüler, der neben mir saß, fragte, ob er meinen Stift leihen könne.', 'Zwei Kommas um den Relativsatz, eins vor „ob“.'],
    ['Weil der Strom ausfiel, konnten wir, obwohl alles vorbereitet war, nicht anfangen.', 'Ein Nebensatz vorne, einer in der Mitte.'],
    ['Er behauptete, nichts gewusst zu haben, und ging.', 'Die Infinitivgruppe wird vorne und hinten abgetrennt, auch vor „und“.'],
    ['Sie scheint den Fehler bereits gefunden zu haben.', 'Nach „scheinen“ steht vor „zu“ kein Komma.'],
    ['Du brauchst mir nichts zu erklären.', 'Nach „brauchen“ steht vor „zu“ kein Komma.'],
    ['Wir treffen uns am Freitag, dem 8. Januar, um 10 Uhr.', 'Das Datum steht hinter dem Wochentag mit Komma. Das zweite darf auch fehlen.', 'Wir treffen uns am Freitag, dem 8. Januar um 10 Uhr.'],
    ['Sie öffnete das Fenster, ohne zu fragen, und setzte sich.', '„ohne zu fragen“ ist eingeschoben und braucht zwei Kommas.'],
    ['Das Gerät, das wir bestellt haben, ist da, aber es fehlt ein Kabel.', 'Zwei um den Relativsatz, eins vor „aber“.'],
    ['Ich weiß, dass du recht hast, und trotzdem ärgert es mich.', 'Der Nebensatz ist zu Ende, deshalb steht auch vor „und“ ein Komma.'],
    ['Wie du weißt, beginnt die Prüfung, sobald alle sitzen.', 'Zwei Nebensätze, einer vorne und einer hinten.'],
    ['Ob er kommt, ist noch nicht sicher.', 'Der Nebensatz „Ob er kommt“ ist das Subjekt und wird abgetrennt.'],
    ['Er kam nicht nur zu spät, sondern hatte auch seine Unterlagen vergessen.', 'Bei „nicht nur … sondern auch“ steht vor „sondern“ ein Komma.'],
    ['Sowohl die Lehrer als auch die Eltern waren zufrieden.', 'Bei „sowohl … als auch“ steht kein Komma.'],
    ['Frau Yilmaz, die den Kurs leitet, bat uns, pünktlich zu sein.', 'Zwei um den Relativsatz, eins vor der Infinitivgruppe.'],
    ['Trotz des starken Regens fand das Fest wie geplant statt.', 'Kein Nebensatz und kein Einschub, also kein Komma.']
  ]
};

const CAPITALS: Record<Level, readonly Line[]> = {
  1: [
    ['Der Hund schläft unter dem Tisch.', 'Nomen schreibt man groß.'],
    ['Meine Schwester sucht ihren Schlüssel.', 'Vor „Schlüssel“ steht ein Begleiter: ihren.'],
    ['Am Abend lesen wir ein Buch.', '„Am“ enthält den Artikel: an dem Abend.'],
    ['Die Freundschaft ist ihm sehr wichtig.', 'Wörter auf -schaft sind Nomen. „wichtig“ ist ein Adjektiv.'],
    ['Im Winter trage ich eine warme Jacke.', '„warme“ ist ein Adjektiv vor dem Nomen und bleibt klein.'],
    ['Unser Lehrer hat heute gute Laune.', '„Laune“ ist ein Nomen, „heute“ ein Adverb.'],
    ['Er braucht Ruhe und frische Luft.', 'Auch Nomen, die man nicht anfassen kann, sind groß.'],
    ['Das Wetter war die ganze Woche schlecht.', '„schlecht“ sagt, wie das Wetter war: Adjektiv.'],
    ['Sie hat große Angst vor Spinnen.', '„Angst“ hat ein Adjektiv vor sich und ist hier ein Nomen.'],
    ['Wir fahren morgen mit dem Zug nach Berlin.', '„morgen“ heißt hier „am nächsten Tag“ und ist klein.'],
    ['Für die Prüfung brauche ich einen Taschenrechner.', 'Wörter auf -ung sind Nomen.'],
    ['Die Lösung steht auf der letzten Seite.', '„letzten“ gehört als Adjektiv zu „Seite“.']
  ],
  2: [
    ['Beim Lernen hört sie gern Musik.', '„Beim“ ist „bei dem“ und macht das Verb zum Nomen.'],
    ['Ich wünsche dir alles Gute.', 'Nach „alles“ wird das Adjektiv zum Nomen.'],
    ['Das Rauchen ist hier verboten.', 'Der Artikel „das“ macht das Verb zum Nomen.'],
    ['Er hat nichts Neues erzählt.', 'Nach „nichts“ wird das Adjektiv zum Nomen.'],
    ['Wir treffen uns morgen Abend am Bahnhof.', 'Nach „morgen“, „heute“ und „gestern“ ist die Tageszeit groß.'],
    ['Abends gehe ich oft joggen.', 'Hier fehlt nichts: „joggen“ ist ein Verb.'],
    ['Zum Schreiben nehme ich einen blauen Stift.', '„Zum“ ist „zu dem“ und macht das Verb zum Nomen.'],
    ['Im Großen und Ganzen war der Tag gut.', '„Im“ enthält den Artikel, beide Adjektive werden zu Nomen.'],
    ['Sein Lachen war im ganzen Haus zu hören.', '„Sein“ ist ein Begleiter. „ganzen“ gehört zu „Haus“.'],
    ['Etwas Schönes ist heute passiert.', 'Nach „etwas“ wird das Adjektiv zum Nomen.'],
    ['Sie kann sehr gut schwimmen und tauchen.', 'Hier fehlt nichts: beides sind Verben ohne Begleiter.'],
    ['Nach langem Überlegen sagte er zu.', 'Das Adjektiv „langem“ zeigt: „Überlegen“ ist hier ein Nomen.']
  ],
  3: [
    ['Von allen Bewerbern war sie am besten vorbereitet.', '„am besten“ antwortet auf „wie?“ und bleibt klein.'],
    ['Es ist das Beste, wenn wir jetzt gehen.', '„das Beste“ hat einen Artikel und kein Nomen hinter sich.'],
    ['Gestern Morgen kam er wieder zu spät.', 'Nach „gestern“ ist die Tageszeit ein Nomen.'],
    ['Er spricht fließend Englisch und lernt Spanisch.', 'Die Namen der Sprachen sind Nomen.'],
    ['Auf Deutsch heißt das anders.', '„auf Deutsch“ schreibt man groß.'],
    ['Wir haben heute Nachmittag nichts Besonderes vor.', 'Tageszeit nach „heute“ und Adjektiv nach „nichts“.'],
    ['Im Folgenden werden die Ergebnisse vorgestellt.', '„Im Folgenden“ ist ein Nomen mit Artikel.'],
    ['Ihm war angst und bange vor der Prüfung.', 'Mit „sein“ und „werden“ bleibt „angst“ klein.'],
    ['Jeder Einzelne hat seinen Beitrag geleistet.', '„jeder Einzelne“ schreibt man groß.'],
    ['Die beiden haben sich lange nicht gesehen.', 'Hier fehlt nichts: „beide“ bleibt immer klein.'],
    ['Freitags arbeitet er immer im Homeoffice.', 'Wochentage mit -s sind klein, hier steht „Freitags“ nur am Satzanfang groß.'],
    ['Vielen Dank für Ihre schnelle Antwort, Frau Kaya.', 'Die höfliche Anrede „Ihre“ ist immer groß.'],
    ['Das Für und Wider muss man abwägen.', 'Der Artikel macht auch „für“ und „wider“ zu Nomen.'],
    ['Er ist schuld daran, dass wir warten.', 'Mit „sein“ bleibt „schuld“ klein: Hier fehlt nichts.']
  ]
};

const PAIRS: Record<Level, readonly Line[]> = {
  1: [
    ['Ich hoffe, ___ du bald gesund wirst.', '„welches du bald gesund wirst“ passt nicht, also dass.', ['dass', 'das']],
    ['___ Auto dort gehört meinem Onkel.', '„Dieses Auto“ passt, also das.', ['Das', 'Dass']],
    ['Er weiß, ___ er kommen soll.', 'Nach „weiß“ beginnt ein Nebensatz, „welches“ passt nicht.', ['dass', 'das']],
    ['Das Buch, ___ du mir geliehen hast, ist spannend.', '„welches du mir geliehen hast“ passt, also das.', ['das', 'dass']],
    ['Ihr ___ heute aber früh dran.', 'Eine Form von „sein“: ihr seid.', ['seid', 'seit']],
    ['Ich wohne ___ drei Jahren hier.', 'Es geht um Zeit: seit.', ['seit', 'seid']],
    ['Kommst du morgen ___?', 'Noch einmal: wieder. „wider“ heißt „gegen“.', ['wieder', 'wider']],
    ['Ich sehe ___ jeden Tag im Bus.', 'Wen sehe ich? Ihn.', ['ihn', 'in']],
    ['Er steht ___ der Küche.', 'Wo? In der Küche.', ['in', 'ihn']],
    ['___ du willst, helfe ich dir.', '„Falls du willst“: wenn.', ['Wenn', 'Wen']],
    ['___ hast du gestern getroffen?', 'Welche Person? Wen.', ['Wen', 'Wenn']],
    ['Kann ___ hier parken?', 'Irgendjemand, also man. „Mann“ ist der Mann.', ['man', 'Mann']],
    ['Gib mir bitte ___ Schlüssel.', 'Der Artikel: den.', ['den', 'denn']],
    ['Ich gehe jetzt, ___ es ist spät.', 'Ein Grund: denn.', ['denn', 'den']],
    ['Sie ist größer ___ ich.', 'Nach dem Komparativ steht als.', ['als', 'wie']]
  ],
  2: [
    ['___ er kommt, ist sicher.', '„Dieses er kommt“ passt nicht, also dass.', ['Dass', 'Das']],
    ['Der Zeuge ___ der Aussage.', '„wider“ heißt „gegen“: widersprechen.', ['widersprach', 'wiedersprach']],
    ['Kannst du den Satz bitte ___?', 'Noch einmal: wiederholen.', ['wiederholen', 'widerholen']],
    ['Sie bleibt zu Hause, sie ist ___ krank.', '„nämlich“ schreibt man ohne h.', ['nämlich', 'nähmlich']],
    ['Der alte Baum ist seit Jahren ___.', 'Das Adjektiv: tot. Das Nomen heißt „der Tod“.', ['tot', 'tod']],
    ['Nach dem ___ seines Vaters zog er um.', 'Das Nomen: der Tod.', ['Tod', 'Tot']],
    ['Er ist so groß ___ sein Bruder.', 'Bei „so …“ steht wie.', ['wie', 'als']],
    ['Seit ihr umgezogen ___, sehen wir uns selten.', '„ihr seid umgezogen“: eine Form von „sein“.', ['seid', 'seit']],
    ['Ich habe das Gefühl, ___ etwas nicht stimmt.', '„welches etwas nicht stimmt“ passt nicht.', ['dass', 'das']],
    ['Das Mädchen, ___ dort sitzt, ist meine Cousine.', '„welches dort sitzt“ passt.', ['das', 'dass']],
    ['Er hat ___ Interesse an dem Thema.', 'Es heißt „das Interesse“, also kein.', ['kein', 'keinen']],
    ['Ich freue mich, ___ ich dich sehe.', '„sobald ich dich sehe“: wenn.', ['wenn', 'wen']],
    ['Sie arbeitet ___ September hier.', 'Es geht um Zeit: seit.', ['seit', 'seid']]
  ],
  3: [
    ['Das ist das Schönste, ___ ich je gesehen habe.', 'Nach einem Superlativ wie „das Schönste“ steht was.', ['was', 'das']],
    ['Das, ___ er sagt, stimmt.', 'Nach „das“, „alles“ und „nichts“ steht was.', ['was', 'dass']],
    ['Wegen ___ Wetters fiel das Spiel aus.', '„wegen“ steht in gutem Deutsch mit dem Genitiv.', ['des schlechten', 'dem schlechten']],
    ['Sie ___ sich der Anweisung.', '„wider“ heißt „gegen“: sich widersetzen.', ['widersetzte', 'wiedersetzte']],
    ['Das Ergebnis spiegelt den Fleiß ___.', '„widerspiegeln“ schreibt man mit einfachem i.', ['wider', 'wieder']],
    ['Ich bin sicher, ___ ich das verstehe.', '„welches ich das verstehe“ passt nicht.', ['dass', 'das']],
    ['An ___ Abend regnete es.', 'Wann? Dativ: an diesem Abend.', ['diesem', 'diesen']],
    ['Anfang ___ Jahres ziehen wir um.', 'Genitiv: dieses Jahres.', ['dieses', 'diesen']],
    ['Er ist der ___ Schüler mit einer Eins.', '„einzig“ lässt sich nicht steigern.', ['einzige', 'einzigste']],
    ['Das ist die ___ Lösung.', '„optimal“ heißt schon „am besten“ und wird nicht gesteigert.', ['optimale', 'optimalste']],
    ['Er tat so, als ___ er krank.', 'Nur vorgestellt, also Konjunktiv II: wäre.', ['wäre', 'war']],
    ['Wenn ich mehr Zeit ___, würde ich kommen.', 'Nur vorgestellt, also Konjunktiv II: hätte.', ['hätte', 'habe']],
    ['Sie erinnert sich ___ den Unfall.', 'Es heißt „sich erinnern an“.', ['an', 'auf']]
  ]
};

const ALL: Record<SpellingDrill, Record<Level, readonly Line[]>> = { commas: COMMAS, capitals: CAPITALS, wordpairs: PAIRS };

export const spellingTasks = (drill: SpellingDrill, level: Level): SpellingTask[] =>
  ALL[drill][level].map(([text, why, more], i) => ({ id: `${drill}-${level}-${i}`, text, why, ...(typeof more === 'string' ? { also: more } : more ? { words: more } : {}) }));

// ---------- capital letters ----------

const small = (word: string) => word.charAt(0).toLocaleLowerCase('de') + word.slice(1);

/** The sentence with only its first word capital, and which words need a capital letter as well. */
export function withoutCapitals(text: string): { words: string[]; capital: number[] } {
  const all = text.split(' ');
  return { words: all.map((w, i) => (i === 0 ? w : small(w))), capital: all.flatMap((w, i) => (i > 0 && w !== small(w) ? [i] : [])) };
}

export const capitalize = (word: string): string => word.charAt(0).toLocaleUpperCase('de') + word.slice(1);

// ---------- which task comes next ----------

export interface Round {
  /** Task ids in the order they were asked. */
  asked: string[];
  /** Got wrong and not yet right again, with how many tasks have been asked since. */
  missed: Record<string, number>;
}

/** Tasks between a mistake and its second try. */
export const BACK_AFTER = 3;

/** A missed task comes back after a few others; else one that was not asked yet, and when all were, the one asked longest ago. */
export function nextSpelling<T extends { id: string }>(tasks: readonly T[], round: Round, random: () => number = Math.random): T {
  const last = round.asked.at(-1);
  const back = tasks.find((x) => x.id !== last && (round.missed[x.id] ?? 0) >= BACK_AFTER);
  if (back) return back;
  const fresh = tasks.filter((x) => !round.asked.includes(x.id));
  if (fresh.length > 0) return fresh[Math.floor(random() * fresh.length)]!;
  return [...tasks].sort((a, b) => round.asked.lastIndexOf(a.id) - round.asked.lastIndexOf(b.id))[0]!;
}

export function afterSpelling(round: Round, id: string, right: boolean): Round {
  const missed = Object.fromEntries(Object.entries(round.missed).filter(([k]) => k !== id).map(([k, n]) => [k, n + 1]));
  return { asked: [...round.asked, id], missed: right ? missed : { ...missed, [id]: 0 } };
}
