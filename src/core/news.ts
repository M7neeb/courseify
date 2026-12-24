// What is new in the app, newest first. The one list behind the "What's new" page (ui/news).
// New in the app = one more item here, in the same commit, under the version in core/version.ts.

import { compareVersions } from './version.ts';

export const NEWS_GROUPS = ['learning', 'tests', 'school', 'tools', 'courses', 'look', 'rest'] as const;
export type NewsGroup = (typeof NEWS_GROUPS)[number];

/** Small real pieces of the app, drawn by ui/news/NewsPicture.svelte. */
export const NEWS_PICTURES = ['courses', 'decks', 'covers', 'dictation', 'verbs', 'commas', 'subjects', 'graph', 'steps', 'page', 'formula', 'month', 'quick', 'chat', 'themes', 'year', 'marks', 'chess', 'learn', 'mastery', 'ways', 'word', 'physics', 'paper', 'ready', 'material', 'listening', 'finds', 'log', 'sheets'] as const;
export type NewsPicture = (typeof NEWS_PICTURES)[number] | { course: string };

/** Where "Show me" goes: an address in the app, a panel that opens, or something of the learner's own. */
export type NewsTarget =
  | `#/${string}`
  | { open: 'quick' | 'ask' }
  /** The course with this id, or the one opened last. */
  | { course: 'lesson' | 'exam' | 'sheet' | 'settings'; id?: string }
  /** The learner's fullest deck of cards. */
  | { deck: 'deck' | 'learn' | 'test' | 'dictate' };

export interface NewsItem {
  id: string;
  group: NewsGroup;
  /** One of the things worth a picture when there is a lot of news. */
  big?: true;
  picture?: NewsPicture;
  /** Left out where there is nothing to look at, such as a mistake that was put right. */
  show?: NewsTarget;
  title: { en: string; de: string };
  /** The first line is always shown, the others open with a tap. */
  en: string[];
  de: string[];
}

export interface Release {
  version: string;
  date: string;
  items: NewsItem[];
}

export const NEWS: Release[] = [
  {
    version: '1.117.0',
    date: '2026-12-24',
    items: [
      {
        id: 'worksheets-read', group: 'school', big: true, picture: 'sheets', show: '#/homework',
        title: { en: 'Courseify reads your worksheets', de: 'Courseify liest deine Arbeitsblätter' },
        en: ['Pick PDF, Word or PowerPoint files for a test. Their headings and learning goals join the list of topics.', 'They are read on your device. Nothing is uploaded.', 'When you make a course from the list, the text of the worksheets goes into it with its page numbers.', 'You find it under Tasks: open a test and tap "See the topics".'],
        de: ['Wähl zu einem Test PDF-, Word- oder PowerPoint-Dateien aus. Überschriften und Lernziele daraus kommen in die Liste der Themen.', 'Gelesen wird auf deinem Gerät. Nichts wird hochgeladen.', 'Erstellst du aus der Liste einen Kurs, geht der Text der Arbeitsblätter mit Seitenzahlen hinein.', 'Du findest es unter Aufgaben: Öffne einen Test und tippe auf „Themen ansehen“.']
      }
    ]
  },
  {
    version: '1.116.0',
    date: '2026-12-24',
    items: [
      {
        id: 'lesson-log', group: 'school', big: true, picture: 'log', show: '#/home',
        title: { en: 'Note what each lesson was about', de: 'Halt fest, was im Unterricht dran war' },
        en: ['When school is over, Home asks about each subject of the day. One line is enough.', 'Often it is one tap: Courseify suggests topics from your homework and the course room.', 'What you note turns up in the topics for your next test.', 'It appears when your timetable is in Courseify.'],
        de: ['Nach der Schule fragt die Startseite nach jedem Fach des Tages. Eine Zeile reicht.', 'Oft genügt ein Tipp: Courseify schlägt Themen aus Hausaufgaben und Kursraum vor.', 'Was du notierst, taucht bei den Themen für den nächsten Test auf.', 'Das erscheint, wenn dein Stundenplan in Courseify steht.']
      }
    ]
  },
  {
    version: '1.115.0',
    date: '2026-12-24',
    items: [
      {
        id: 'test-scope', group: 'school', big: true, picture: 'finds', show: '#/homework',
        title: { en: 'See what could come up in a test', de: 'Sieh, was im Test drankommen könnte' },
        en: ['Courseify looks through your course room, homework, notes, messages and notebooks and lists the topics, with the reason for each.', 'Tick what fits, add what is missing, or paste the whole list from your teacher.', 'Then learn by plan, or make a course from exactly these topics.', 'Open a test under Tasks and tap "See the topics".'],
        de: ['Courseify durchsucht Kursraum, Hausaufgaben, Notizen, Nachrichten und Hefte und listet die Themen auf, jedes mit Begründung.', 'Hak an, was passt, ergänze, was fehlt, oder füg die ganze Liste der Lehrkraft ein.', 'Dann lernst du nach Plan oder erstellst einen Kurs aus genau diesen Themen.', 'Öffne unter Aufgaben einen Test und tippe auf „Themen ansehen“.']
      }
    ]
  },
  {
    version: '1.114.0',
    date: '2026-12-24',
    items: [
      {
        id: 'listening', group: 'learning', big: true, picture: 'listening', show: '#/drills/listening',
        title: { en: 'Train your listening for English', de: 'Hörverstehen für Englisch üben' },
        en: ['Twelve texts read aloud, from a voicemail to a lecture, with questions like in the exam.', 'Tick "Like in the exam" and you can listen twice at most.', 'Afterwards you see the text, and "Hear the spot" plays the line with the answer.'],
        de: ['Zwölf vorgelesene Texte, von der Sprachnachricht bis zum Vortrag, mit Fragen wie in der Prüfung.', 'Hak „Wie in der Prüfung“ an, dann kannst du höchstens zweimal hören.', 'Danach siehst du den Text, und „Stelle anhören“ spielt die Zeile mit der Antwort.']
      }
    ]
  },
  {
    version: '1.113.0',
    date: '2026-12-24',
    items: [
      {
        id: 'test-material', group: 'tests', big: true, picture: 'material', show: '#/homework',
        title: { en: 'Your test finds its practice', de: 'Dein Test findet seine Übungen' },
        en: ['Open the plan of a test. "To practise with" shows the deck, the drills and a worksheet that fit its topics.', 'Write the topics down as your teacher named them, such as "rhetorical devices" or "braking distance".', 'The page of a subject leads to its ready-made decks.'],
        de: ['Öffne den Plan eines Tests. „Zum Üben“ zeigt den Stapel, die Übungen und ein Arbeitsblatt zu seinen Themen.', 'Trag die Themen so ein, wie sie im Unterricht heißen, zum Beispiel „Stilmittel“ oder „Bremsweg“.', 'Die Seite eines Fachs führt zu seinen fertigen Stapeln.']
      }
    ]
  },
  {
    version: '1.112.0',
    date: '2026-12-24',
    items: [
      {
        id: 'ready-decks', group: 'learning', big: true, picture: 'ready', show: '#/my-cards/ready',
        title: { en: 'Decks you don\'t have to type', de: 'Stapel, die du nicht tippen musst' },
        en: ['18 ready-made decks: exam English, false friends, rhetorical devices, IT abbreviations, units and more. One tap adds one to your cards.', 'You can learn, test, dictate and change them like your own.', 'Rhetorical devices and business terms show the explanation and ask for the word.'],
        de: ['18 fertige Stapel: Englisch für die Klausur, falsche Freunde, Stilmittel, IT-Abkürzungen, Einheiten und mehr. Ein Tipp, und du hast sie.', 'Du kannst sie lernen, testen, diktieren lassen und ändern wie eigene.', 'Bei Stilmitteln und Wirtschaft steht die Erklärung da, und du nennst den Begriff.']
      }
    ]
  },
  {
    version: '1.111.0',
    date: '2026-12-24',
    items: [
      {
        id: 'worksheets', group: 'learning', big: true, picture: 'paper', show: '#/drills/sheet',
        title: { en: 'Print your own worksheet', de: 'Druck dein eigenes Arbeitsblatt' },
        en: ['Pick a topic, a level and how many problems. The solutions go on a page of their own.', 'There is squared space to work in, and a line for each answer.', 'Share the link, and a friend gets exactly the same sheet.', 'Works for maths, physics, electronics, IT, business, commas and English verbs.'],
        de: ['Wähl Thema, Stufe und Anzahl der Aufgaben. Die Lösungen kommen auf eine eigene Seite.', 'Es gibt Karos zum Rechnen und eine Zeile für jede Antwort.', 'Teil den Link, und jemand anders bekommt genau dasselbe Blatt.', 'Geht für Mathe, Physik, Elektrotechnik, IT, Wirtschaft, Kommas und englische Verben.']
      },
      {
        id: 'empty-page', group: 'rest', picture: 'page',
        title: { en: 'No empty page after printing', de: 'Keine leere Seite beim Drucken' },
        en: ['Printing a notebook page or the formulas could add an empty sheet at the end. That is right now.'],
        de: ['Beim Drucken von Heftseiten und Formeln kam am Ende manchmal ein leeres Blatt. Das stimmt jetzt.']
      }
    ]
  },
  {
    version: '1.110.0',
    date: '2026-12-24',
    items: [
      {
        id: 'course-physics', group: 'courses', big: true, picture: { course: 'physik-mechanik-waerme' }, show: { course: 'lesson', id: 'physik-mechanik-waerme' },
        title: { en: 'A course for physics', de: 'Ein Kurs für Physik' },
        en: ['22 lessons on motion, forces, energy, pressure and heat, with worked examples and a whole exam question.'],
        de: ['22 Lektionen zu Bewegung, Kraft, Energie, Druck und Wärme, mit Beispielen und einer ganzen Prüfungsaufgabe.']
      },
      {
        id: 'physics-drills', group: 'learning', big: true, picture: 'physics', show: '#/drills/in-physics',
        title: { en: 'Physics drills with every step', de: 'Physik üben mit jedem Schritt' },
        en: ['Eleven drills with new numbers each time: km/h and m/s, braking distance, friction, levers, power, heat and more.', 'Tap Mixed for ten problems of different kinds, the way a test asks.'],
        de: ['Elf Übungen mit immer neuen Zahlen: km/h und m/s, Bremsweg, Reibung, Hebel, Leistung, Wärme und mehr.', 'Tipp auf „Gemischt“ für zehn verschiedene Aufgaben, so wie im Test.']
      },
      {
        id: 'graph-comma', group: 'rest', picture: 'graph',
        title: { en: 'Graphs write German numbers right', de: 'Graphen schreiben Zahlen mit Komma' },
        en: ['On the German pages graphs wrote 1.2 instead of 1,2. That is right now.'],
        de: ['Auf deutschen Seiten stand an Graphen 1.2 statt 1,2. Das stimmt jetzt.']
      }
    ]
  },
  {
    version: '1.109.0',
    date: '2026-12-24',
    items: [
      {
        id: 'whats-new', group: 'rest', picture: 'courses', show: '#/settings',
        title: { en: 'Try what is new right away', de: 'Neues gleich ausprobieren' },
        en: ['After an update you see what is new, once, with a button that takes you there.', 'To read it again, open Settings and tap the version number at the top.'],
        de: ['Nach einem Update siehst du einmal, was neu ist, mit einem Knopf, der dich hinbringt.', 'Zum Nachlesen: Einstellungen öffnen und oben auf die Versionsnummer tippen.']
      }
    ]
  },
  {
    version: '1.108.0',
    date: '2026-12-24',
    items: [
      {
        id: 'decks', group: 'look', big: true, picture: 'decks', show: '#/my-cards',
        title: { en: 'See how well you know each deck', de: 'Sieh, wie gut jeder Stapel sitzt' },
        en: ['Every deck has a picture, the colour of its subject and a bar: firm, being learned, new.', 'The page of a deck starts with the ways to learn it.'],
        de: ['Jeder Stapel hat ein Bild, die Farbe seines Fachs und einen Balken: fest, im Lernen, neu.', 'Die Seite eines Stapels beginnt mit den Wegen, ihn zu lernen.']
      },
      {
        id: 'add-cards', group: 'learning', picture: 'ways', show: '#/my-cards/new/many',
        title: { en: 'New cards in one place', de: 'Neue Karten an einem Ort' },
        en: ['Type one card, paste a whole list or start from a picture. Pick the way above the form.'],
        de: ['Schreib eine Karte, füg eine ganze Liste ein oder fang mit einem Bild an. Den Weg wählst du über dem Formular.']
      }
    ]
  },
  {
    version: '1.107.0',
    date: '2026-12-24',
    items: [
      {
        id: 'dictation', group: 'learning', big: true, picture: 'dictation', show: '#/drills/dictation',
        title: { en: 'Practise dictation', de: 'Diktat üben' },
        en: ['The app reads a sentence aloud, you write it, and wrong words are marked.', 'Tap "Slowly" to hear it again at half the pace.', 'German and English, in three levels.'],
        de: ['Die App liest einen Satz vor, du schreibst ihn, und falsche Wörter werden markiert.', 'Tipp auf „Langsam“, um ihn ruhiger zu hören.', 'Deutsch und Englisch, in drei Stufen.']
      },
      {
        id: 'deck-dictation', group: 'learning', picture: 'word', show: { deck: 'dictate' },
        title: { en: 'Have your own words dictated', de: 'Lass dir deine Wörter diktieren' },
        en: ['Open a deck and tap Dictation. Words you miss come again until all are right.'],
        de: ['Öffne einen Stapel und tipp auf Diktat. Was falsch war, kommt noch einmal, bis alles stimmt.']
      }
    ]
  },
  {
    version: '1.106.0',
    date: '2026-12-24',
    items: [
      {
        id: 'covered-spots', group: 'learning', big: true, picture: 'covers', show: '#/my-cards/new/picture',
        title: { en: 'Turn a photo into cards', de: 'Mach aus einem Foto Karten' },
        en: ['Take a photo of a circuit or the board and draw boxes over the labels. Every box asks what is under it.', 'It also works with a photo in a notebook, a note or a task: open it and tap "Make cards of it".'],
        de: ['Fotografiere eine Schaltung oder die Tafel und zieh Kästchen über die Beschriftung. Jedes Kästchen fragt, was darunter steht.', 'Das geht auch mit einem Foto in Heft, Notiz oder Aufgabe: öffnen und auf „Karten daraus machen“ tippen.']
      },
      {
        id: 'card-photo', group: 'learning', picture: 'decks', show: '#/my-cards/new/one',
        title: { en: 'Pictures on your cards', de: 'Bilder auf deinen Karten' },
        en: ['Tap Picture above the front or the back of a new card. On a computer you can paste one.'],
        de: ['Tipp bei einer neuen Karte über Vorder- oder Rückseite auf „Bild“. Am Computer kannst du eins einfügen.']
      },
      {
        id: 'backup-photos', group: 'rest', picture: 'page',
        title: { en: 'Photos are in the backup file', de: 'Fotos sind in der Sicherung' },
        en: ['The backup file left out your photos. Now they are in it.'],
        de: ['In der Sicherungsdatei fehlten deine Fotos. Jetzt sind sie dabei.']
      }
    ]
  },
  {
    version: '1.105.0',
    date: '2026-12-24',
    items: [
      {
        id: 'subject-drills', group: 'learning', show: '#/drills/in-languages',
        title: { en: 'Drills that fit your subject', de: 'Übungen, die zum Fach passen' },
        en: ['The page of a subject leads to its drills: commas for German, verbs for English, equations for maths.', 'A test on commas, spelling or irregular verbs shows the drill that helps.'],
        de: ['Die Seite eines Fachs führt zu seinen Übungen: Kommas in Deutsch, Verben in Englisch, Gleichungen in Mathe.', 'Ein Test über Kommas, Rechtschreibung oder unregelmäßige Verben zeigt die Übung, die hilft.']
      }
    ]
  },
  {
    version: '1.104.0',
    date: '2026-12-24',
    items: [
      {
        id: 'verbs', group: 'learning', big: true, picture: 'verbs', show: '#/drills/verbs',
        title: { en: 'Learn 79 irregular verbs', de: 'Lern 79 unregelmäßige Verben' },
        en: ['Type both forms, and Enter takes you to the next verb.', 'Three levels. A verb you miss comes back a little later.'],
        de: ['Schreib beide Formen, mit Enter geht es zum nächsten Verb.', 'Drei Stufen. Ein Verb, das du nicht wusstest, kommt kurz danach wieder.']
      }
    ]
  },
  {
    version: '1.103.0',
    date: '2026-12-24',
    items: [
      {
        id: 'commas', group: 'learning', big: true, picture: 'commas', show: '#/drills/commas',
        title: { en: 'Set the commas right', de: 'Setz die Kommas richtig' },
        en: ['Tap the word a comma belongs after. Every sentence shows its rule.', 'There are drills for capital letters too, and for das and dass, seit and seid.', 'A sentence you got wrong comes back a few tasks later.'],
        de: ['Tipp auf das Wort, hinter das ein Komma gehört. Jeder Satz zeigt seine Regel.', 'Es gibt auch Übungen zur Großschreibung und zu das und dass, seit und seid.', 'Ein Satz, der falsch war, kommt ein paar Aufgaben später wieder.']
      }
    ]
  },
  {
    version: '1.102.0',
    date: '2026-12-24',
    items: [
      {
        id: 'subject-colours', group: 'look', big: true, picture: 'subjects', show: '#/subjects',
        title: { en: 'Pick a colour for each subject', de: 'Gib jedem Fach seine Farbe' },
        en: ['Open a subject and choose its colour. It shows on Home, in the calendar and in the timetable.', 'Common subjects start with one: maths blue, German red, English yellow.', 'A new subject no longer changes the colours of the others.'],
        de: ['Öffne ein Fach und wähl seine Farbe. Sie gilt auf der Startseite, im Kalender und im Stundenplan.', 'Übliche Fächer haben schon eine: Mathe blau, Deutsch rot, Englisch gelb.', 'Ein neues Fach ändert die Farben der anderen nicht mehr.']
      }
    ]
  },
  {
    version: '1.101.0',
    date: '2026-12-24',
    items: [
      {
        id: 'course-german', group: 'courses', big: true, picture: { course: 'deutsch-schreiben-analysieren' }, show: { course: 'lesson', id: 'deutsch-schreiben-analysieren' },
        title: { en: 'A course for German', de: 'Ein Kurs für Deutsch' },
        en: ['22 lessons for the exam: commas, analysing a text, writing an argument, poems, plays and the epochs.'],
        de: ['22 Lektionen für die Prüfung: Kommas, Textanalyse, Erörterung, Gedichte, Dramen und die Epochen.']
      },
      {
        id: 'next-question', group: 'rest',
        title: { en: 'On to the next question', de: 'Weiter zur nächsten Frage' },
        en: ['After a right answer the button at the bottom still said Check and counted another try. Now it leads on.'],
        de: ['Nach einer richtigen Antwort stand unten noch „Prüfen“, und ein weiterer Versuch wurde gezählt. Jetzt geht es dort weiter.']
      }
    ]
  },
  {
    version: '1.100.0',
    date: '2026-12-24',
    items: [
      {
        id: 'more-tools', group: 'tools', big: true, picture: 'graph', show: '#/calc/integral',
        title: { en: 'Integrals and tangents, step by step', de: 'Integrale und Tangenten, Schritt für Schritt' },
        en: ['Type your function and read every step of the way.', 'Fifteen new tools, also for triangles, vectors, growth and the binomial distribution.', 'For IT: IPv6 addresses, RAID and file rights. For electronics: cable size and the resistor for an LED.'],
        de: ['Gib deine Funktion ein und lies jeden Schritt des Rechenwegs.', 'Fünfzehn neue Rechner, auch für Dreiecke, Vektoren, Wachstum und die Binomialverteilung.', 'Für IT: IPv6-Adressen, RAID und Dateirechte. Für Elektrotechnik: Leitungsquerschnitt und Vorwiderstand einer LED.']
      }
    ]
  },
  {
    version: '1.99.0',
    date: '2026-12-24',
    items: [
      {
        id: 'course-english', group: 'courses', big: true, picture: { course: 'englisch-grammatik-schreiben' }, show: { course: 'lesson', id: 'englisch-grammatik-schreiben' },
        title: { en: 'A course for English', de: 'Ein Kurs für Englisch' },
        en: ['Grammar and the texts of the exam: summary, comment, charts and formal e-mails, explained in German.'],
        de: ['Grammatik und die Texte der Prüfung: Summary, Comment, Diagramme und formelle E-Mails, auf Deutsch erklärt.']
      },
      {
        id: 'word-tests', group: 'tests', picture: 'ways', show: '#/homework',
        title: { en: 'Vocabulary tests with your word list', de: 'Vokabeltests mit deiner Wortliste' },
        en: ['Open the plan of a vocabulary test, paste the words and start learning them.'],
        de: ['Öffne den Plan eines Vokabeltests, füg die Wörter ein und fang an zu lernen.']
      },
      {
        id: 'answer-order', group: 'rest',
        title: { en: 'Answers in a new order each time', de: 'Antworten jedes Mal neu gemischt' },
        en: ['In many ready-made courses the right answer was often the first one. Now the order changes.', 'An apostrophe typed on a phone no longer makes a right answer wrong.'],
        de: ['In vielen fertigen Kursen stand die richtige Antwort oft oben. Jetzt wechselt die Reihenfolge.', 'Ein Apostroph vom Handy macht eine richtige Antwort nicht mehr falsch.']
      }
    ]
  },
  {
    version: '1.98.0',
    date: '2026-12-24',
    items: [
      {
        id: 'learn-deck', group: 'learning', big: true, picture: 'learn', show: { deck: 'learn' },
        title: { en: 'Learn a deck until it sticks', de: 'Lern einen Stapel, bis er sitzt' },
        en: ['Pick the answer, write it, then the other way round, until every word is right.', 'Wrong letters are marked, and letters that are hard to reach have their own keys.'],
        de: ['Erst auswählen, dann schreiben, dann andersherum, bis jedes Wort stimmt.', 'Falsche Buchstaben werden markiert, und schwer erreichbare haben eigene Tasten.']
      },
      {
        id: 'deck-test', group: 'tests', picture: 'marks', show: { deck: 'test' },
        title: { en: 'A practice test on your deck', de: 'Ein Probetest zu deinem Stapel' },
        en: ['All words on one page, with points and a mark. You can learn the wrong ones right away.'],
        de: ['Alle Wörter auf einem Blatt, mit Punkten und Note. Die falschen kannst du gleich lernen.']
      },
      {
        id: 'year', group: 'look', picture: 'year', show: '#/profile',
        title: { en: 'Your year in squares', de: 'Dein Jahr in Kästchen' },
        en: ['Your profile shows every day you studied. Time with the focus timer counts too.'],
        de: ['Dein Profil zeigt jeden Tag, an dem du gelernt hast. Auch die Zeit mit dem Fokus-Timer zählt.']
      }
    ]
  },
  {
    version: '1.97.0',
    date: '2026-12-24',
    items: [
      {
        id: 'tools', group: 'tools', big: true, picture: 'steps', show: '#/calc/pq',
        title: { en: 'Solve it and see every step', de: 'Löse es und sieh jeden Schritt' },
        en: ['Quadratic equations, systems of equations, fractions, subnets, truth tables and more. Put your numbers in and read the way.', 'A worked solution can go straight into your notebook.'],
        de: ['Quadratische Gleichungen, Gleichungssysteme, Brüche, Subnetze, Wahrheitstabellen und mehr. Zahlen eingeben, Rechenweg lesen.', 'Eine fertige Lösung kann direkt in dein Heft.']
      },
      {
        id: 'calculator', group: 'tools', picture: 'steps', show: '#/calc',
        title: { en: 'A calculator', de: 'Ein Taschenrechner' },
        en: ['With fractions, angles and powers. It keeps the sums you did before.'],
        de: ['Mit Brüchen, Winkeln und Potenzen. Deine letzten Rechnungen bleiben stehen.']
      },
      {
        id: 'plotter', group: 'tools', picture: 'graph', show: '#/calc/plot',
        title: { en: 'The plotter finds the points for you', de: 'Der Plotter findet die Punkte für dich' },
        en: ['Type a function and get its zeros, high and low points, and where two curves cross.'],
        de: ['Gib eine Funktion ein und du bekommst Nullstellen, Hoch- und Tiefpunkte und Schnittpunkte.']
      }
    ]
  },
  {
    version: '1.96.0',
    date: '2026-12-23',
    items: [
      {
        id: 'library', group: 'look', big: true, picture: 'courses', show: '#/library',
        title: { en: 'Every course has a picture', de: 'Jeder Kurs hat ein Bild' },
        en: ['Your courses stand on a shelf now. Tap a subject at the top to see only its own.'],
        de: ['Deine Kurse stehen jetzt im Regal. Tipp oben auf ein Fach, um nur seine zu sehen.']
      }
    ]
  },
  {
    version: '1.95.0',
    date: '2026-12-23',
    items: [
      {
        id: 'course-maths', group: 'courses', big: true, picture: { course: 'mathe-funktionen' }, show: { course: 'lesson', id: 'mathe-funktionen' },
        title: { en: 'A course for maths', de: 'Ein Kurs für Mathe' },
        en: ['Functions, from straight lines to exponentials, with graphs you can move and a whole exam question.'],
        de: ['Funktionen, von der Geraden bis zur Exponentialfunktion, mit beweglichen Graphen und einer ganzen Prüfungsaufgabe.']
      },
      {
        id: 'course-networks', group: 'courses', picture: { course: 'netzwerke-grundlagen' }, show: { course: 'lesson', id: 'netzwerke-grundlagen' },
        title: { en: 'A course for networks', de: 'Ein Kurs für Netzwerke' },
        en: ['From the cable to the subnet, with many worked addresses.'],
        de: ['Vom Kabel bis zum Subnetz, mit vielen durchgerechneten Adressen.']
      },
      {
        id: 'open-units', group: 'courses',
        title: { en: 'Open a locked unit anyway', de: 'Öffne eine gesperrte Einheit trotzdem' },
        en: ['Test before you got that far? Tap "Open it anyway" on the locked unit.'],
        de: ['Der Test kommt, bevor du so weit bist? Tipp in der gesperrten Einheit auf „Trotzdem öffnen“.']
      }
    ]
  },
  {
    version: '1.94.0',
    date: '2026-12-23',
    items: [
      {
        id: 'notebooks', group: 'learning', big: true, picture: 'page', show: '#/notebook',
        title: { en: 'A notebook for each subject', de: 'Ein Heft für jedes Fach' },
        en: ['Write pages with headings, terms, formulas, tables and photos. They save by themselves.', 'Tap "Quiz me" and the terms and formulas are covered.', 'The terms of a page become flashcards with one tap.', 'From a test you can start a summary with its topics filled in.'],
        de: ['Schreib Seiten mit Überschriften, Begriffen, Formeln, Tabellen und Fotos. Gespeichert wird von selbst.', 'Tipp auf „Abfragen“, und Begriffe und Formeln werden verdeckt.', 'Aus den Begriffen einer Seite werden mit einem Tipp Karteikarten.', 'Von einem Test aus beginnst du eine Zusammenfassung, in der seine Themen schon stehen.']
      }
    ]
  },
  {
    version: '1.93.0',
    date: '2026-12-23',
    items: [
      {
        id: 'formulas', group: 'tools', big: true, picture: 'formula', show: '#/formulas',
        title: { en: 'Formulas that work themselves out', de: 'Formeln, die sich selbst umstellen' },
        en: ['Type in what is given. The formula is rearranged and worked out, with every step.', 'More than 100, for electronics, maths, IT, physics and business.', 'Star the ones you use, print a subject, or learn them as cards.'],
        de: ['Gib ein, was gegeben ist. Die Formel wird umgestellt und ausgerechnet, mit jedem Schritt.', 'Über 100 Stück, für Elektrotechnik, Mathe, IT, Physik und Wirtschaft.', 'Markiere, was du brauchst, druck ein Fach aus oder lern die Formeln als Karten.']
      }
    ]
  },
  {
    version: '1.92.0',
    date: '2026-12-23',
    items: [
      {
        id: 'sheet-fixed', group: 'rest', show: { course: 'sheet' },
        title: { en: 'Cheat sheets show everything again', de: 'Spickzettel zeigen wieder alles' },
        en: ['They were stuck to the bottom of the screen with their text cut off. That is right now.'],
        de: ['Sie klebten am unteren Rand, und der Text war abgeschnitten. Das stimmt jetzt wieder.']
      }
    ]
  },
  {
    version: '1.91.0',
    date: '2026-12-23',
    items: [
      {
        id: 'lesson-tap', group: 'school', show: '#/home',
        title: { en: 'Write homework down in class', de: 'Schreib Hausaufgaben im Unterricht auf' },
        en: ['Tap the lesson that is on at the top of Home and write the homework or a note into it.'],
        de: ['Tipp oben auf der Startseite auf die laufende Stunde und trag Hausaufgabe oder Notiz ein.']
      }
    ]
  },
  {
    version: '1.89.0',
    date: '2026-12-23',
    items: [
      {
        id: 'pack-bag', group: 'school', show: '#/home',
        title: { en: 'Know what to pack', de: 'Wissen, was in die Tasche muss' },
        en: ['In the evening Home lists the subjects of the next school day.'],
        de: ['Am Abend zeigt die Startseite die Fächer des nächsten Schultags.']
      },
      {
        id: 'one-mark', group: 'school', picture: 'marks', show: '#/grades',
        title: { en: 'Where one good mark is enough', de: 'Wo eine gute Note reicht' },
        en: ['Grades names the subjects where one good mark lifts the grade on your report.'],
        de: ['Unter Noten siehst du die Fächer, in denen eine gute Note die Zeugnisnote hebt.']
      }
    ]
  },
  {
    version: '1.88.0',
    date: '2026-12-23',
    items: [
      {
        id: 'find-files', group: 'school', show: '#/school',
        title: { en: 'Find files from your course rooms', de: 'Finde Dateien aus deinen Kursräumen' },
        en: ['The search at the top finds files, letters from school and your teachers.', 'Course rooms open by topic, and mails take one line together.'],
        de: ['Die Suche oben findet Dateien, Briefe der Schule und deine Lehrkräfte.', 'Kursräume öffnen sich nach Themen, und Mails stehen zusammen in einer Zeile.']
      }
    ]
  },
  {
    version: '1.87.0',
    date: '2026-12-23',
    items: [
      {
        id: 'calendar', group: 'school', big: true, picture: 'month', show: '#/calendar',
        title: { en: 'Your whole month at a glance', de: 'Dein ganzer Monat auf einen Blick' },
        en: ['Every day shows its lessons, tests and homework in the colours of the subjects. Tap a day to open it.', 'Holidays and trips run through the month as one bar.', 'On a phone, swipe to turn the page.', 'Hide what you don\'t need: school, tests, homework, dates or studying.'],
        de: ['Jeder Tag zeigt Stunden, Tests und Aufgaben in den Farben der Fächer. Tipp auf einen Tag, um ihn zu öffnen.', 'Ferien und Fahrten laufen als ein Balken durch den Monat.', 'Am Handy blätterst du mit einem Wisch.', 'Blende aus, was du nicht brauchst: Schule, Tests, Aufgaben, Termine oder Lernen.']
      },
      {
        id: 'school-changes', group: 'school', picture: 'month', show: '#/school',
        title: { en: 'What changed at school', de: 'Was sich in der Schule geändert hat' },
        en: ['A cancelled lesson, a test that was moved, a new mark: School apps lists what is new since your last look.', 'It also shows what you still have to hand in.'],
        de: ['Eine Stunde fällt aus, ein Test wird verschoben, eine Note ist da: Schul-Apps zeigt, was seit dem letzten Blick neu ist.', 'Dort steht auch, was du noch abgeben musst.']
      }
    ]
  },
  {
    version: '1.86.0',
    date: '2026-12-23',
    items: [
      {
        id: 'exam-units', group: 'tests', picture: 'mastery', show: { course: 'exam' },
        title: { en: 'See which unit needs work', de: 'Sieh, welche Einheit Übung braucht' },
        en: ['After a mock exam you see how each unit went, the weakest first, with links to its lessons.'],
        de: ['Nach einer Probeprüfung siehst du, wie jede Einheit lief, die schwächste zuerst, mit Links zu ihren Lektionen.']
      }
    ]
  },
  {
    version: '1.85.0',
    date: '2026-12-23',
    items: [
      {
        id: 'less-time', group: 'school', show: '#/home',
        title: { en: 'Less time today?', de: 'Heute weniger Zeit?' },
        en: ['Say how much fits into today. The plan moves the rest to the days that are left.'],
        de: ['Sag, wie viel heute hineinpasst. Der Plan verteilt den Rest auf die übrigen Tage.']
      }
    ]
  },
  {
    version: '1.84.0',
    date: '2026-12-23',
    items: [
      {
        id: 'mixed-drills', group: 'learning', show: '#/drills/in-maths',
        title: { en: 'Mixed sets, the way a test asks', de: 'Gemischte Sets, so wie ein Test fragt' },
        en: ['Ten problems from one topic, a different kind each time. Pick a topic and tap Mixed.'],
        de: ['Zehn Aufgaben aus einem Thema, jedes Mal eine andere Art. Thema wählen und auf „Gemischt“ tippen.']
      }
    ]
  },
  {
    version: '1.83.0',
    date: '2026-12-23',
    items: [
      {
        id: 'quick', group: 'school', big: true, picture: 'quick', show: { open: 'quick' },
        title: { en: 'One line is enough', de: 'Eine Zeile genügt' },
        en: ['Tap the plus at the top and write "Maths p. 43 by Friday". It becomes homework with subject and day.', 'Tests, dates and notes work the same way. On a computer, press N.', 'You can add a photo of the board.'],
        de: ['Tipp oben auf das Plus und schreib „Mathe S. 43 bis Freitag“. Daraus wird eine Hausaufgabe mit Fach und Tag.', 'Mit Tests, Terminen und Notizen geht es genauso. Am Computer drückst du N.', 'Ein Foto von der Tafel kann auch dazu.']
      }
    ]
  },
  {
    version: '1.82.0',
    date: '2026-12-22',
    items: [
      {
        id: 'themes', group: 'look', big: true, picture: 'themes', show: '#/settings/section/appearance',
        title: { en: 'New themes, calm and easy to read', de: 'Neue Designs, ruhig und gut lesbar' },
        en: ['Sea, Walnut, Marble, Clock and Rosewood join Board. Each works by day and by night.'],
        de: ['Neu neben Brett: Meer, Nussbaum, Marmor, Uhr und Rosenholz. Jedes gibt es für Tag und Nacht.']
      }
    ]
  },
  {
    version: '1.81.0',
    date: '2026-12-22',
    items: [
      {
        id: 'side-chat', group: 'learning', big: true, picture: 'chat', show: { open: 'ask' },
        title: { en: 'Ask while you study', de: 'Frag, während du lernst' },
        en: ['Tap the speech bubble at the top and ask. The lesson or question that is open goes along.', 'Without a key it opens your own Claude or ChatGPT with your question copied. With a key the answer appears in the app.', 'It stays off while you write an exam or a test.'],
        de: ['Tipp oben auf die Sprechblase und frag. Die offene Lektion oder Frage geht mit.', 'Ohne Schlüssel öffnet sich dein eigenes Claude oder ChatGPT, die Frage ist schon kopiert. Mit Schlüssel erscheint die Antwort in der App.', 'Während einer Prüfung oder eines Tests ist der Chat aus.']
      }
    ]
  },
  {
    version: '1.78.0',
    date: '2026-12-22',
    items: [
      {
        id: 'practice-tests', group: 'tests', big: true, picture: 'marks', show: '#/homework',
        title: { en: 'Try the test before the test', de: 'Schreib den Test vor dem Test' },
        en: ['Open a test under Homework and tap Practice test: questions on its topics, against the clock, with a mark.', 'What went badly comes up more often in your plan.'],
        de: ['Öffne einen Test unter Aufgaben und tipp auf Probetest: Fragen zu seinen Themen, auf Zeit und mit Note.', 'Was schlecht lief, kommt im Plan öfter dran.']
      },
      {
        id: 'session', group: 'learning', show: '#/session',
        title: { en: 'Everything for today in one go', de: 'Alles für heute am Stück' },
        en: ['Start a study session: one thing after the other, the hardest first, with a timer and breaks.'],
        de: ['Starte eine Lernrunde: eins nach dem anderen, das Schwerste zuerst, mit Timer und Pausen.']
      }
    ]
  },
  {
    version: '1.77.0',
    date: '2026-12-22',
    items: [
      {
        id: 'games-shelf', group: 'tests', picture: 'chess', show: '#/games',
        title: { en: 'Games with one tap', de: 'Spiele mit einem Tipp' },
        en: ['Every game has its own picture now. Tap it and you are in.'],
        de: ['Jedes Spiel hat jetzt sein eigenes Bild. Antippen, und es geht los.']
      }
    ]
  },
  {
    version: '1.74.0',
    date: '2026-12-22',
    items: [
      {
        id: 'speaking', group: 'courses', show: { course: 'settings' },
        title: { en: 'Language courses speak', de: 'Sprachkurse sprechen' },
        en: ['Tap a foreign word or sentence to hear it. Tap again to hear it slowly.', 'There are conversations to listen to, and you can take one of the parts.'],
        de: ['Tipp auf ein fremdes Wort oder einen Satz, um ihn zu hören. Noch ein Tipp, und er kommt langsam.', 'Es gibt Gespräche zum Anhören, und du kannst eine der Rollen übernehmen.']
      }
    ]
  },
  {
    version: '1.72.0',
    date: '2026-12-22',
    items: [
      {
        id: 'reminders', group: 'school', show: '#/settings/section/reminders',
        title: { en: 'Reminders on your phone', de: 'Erinnerungen aufs Handy' },
        en: ['Tomorrow\'s lessons in the evening, changes before school, and when it is time to study. Also when the app is closed.'],
        de: ['Am Abend der nächste Tag, vor der Schule die Änderungen, und wann Lernzeit ist. Auch bei geschlossener App.']
      }
    ]
  },
  {
    version: '1.68.0',
    date: '2026-12-22',
    items: [
      {
        id: 'shared-computer', group: 'rest', show: '#/settings/section/data',
        title: { en: 'Safe on a school computer', de: 'Sicher am Schul-PC' },
        en: ['Choose "Connect on a school or shared computer". When you close the tab, nothing of yours is left.'],
        de: ['Wähl „An einem Schul- oder fremden PC verbinden“. Wenn du den Tab schließt, bleibt nichts von dir zurück.']
      }
    ]
  },
  {
    version: '1.67.0',
    date: '2026-12-22',
    items: [
      {
        id: 'subjects', group: 'school', picture: 'subjects', show: '#/subjects',
        title: { en: 'A page for every subject', de: 'Eine Seite für jedes Fach' },
        en: ['Marks, tests, homework, notes, the next lesson and the course to learn with, all together.'],
        de: ['Noten, Tests, Aufgaben, Notizen, die nächste Stunde und der passende Kurs, alles zusammen.']
      }
    ]
  },
  {
    version: '1.66.0',
    date: '2026-12-22',
    items: [
      {
        id: 'school-apps', group: 'school', big: true, picture: 'month', show: '#/school',
        title: { en: 'Connect Untis, Moodle and IServ', de: 'Verbinde Untis, Moodle und IServ' },
        en: ['Sign in once. Timetable, homework, tests and dates then come in by themselves.'],
        de: ['Einmal anmelden. Stundenplan, Hausaufgaben, Tests und Termine kommen dann von selbst.']
      }
    ]
  },
  {
    version: '1.62.0',
    date: '2026-12-22',
    items: [
      {
        id: 'test-plan', group: 'tests', show: '#/homework',
        title: { en: 'A plan for your next test', de: 'Ein Plan für deinen nächsten Test' },
        en: ['Add the test under Homework. The lessons and practice are spread over the days that are left.'],
        de: ['Trag den Test unter Aufgaben ein. Lektionen und Übungen werden auf die übrigen Tage verteilt.']
      }
    ]
  },
  {
    version: '1.52.0',
    date: '2026-12-22',
    items: [
      {
        id: 'grades', group: 'school', picture: 'marks', show: '#/grades',
        title: { en: 'Your marks and what you need next', de: 'Deine Noten und was du noch brauchst' },
        en: ['Enter your marks, see the average of each subject and what the next test has to be.'],
        de: ['Trag deine Noten ein, sieh den Schnitt jedes Fachs und was der nächste Test werden muss.']
      }
    ]
  },
  {
    version: '1.49.0',
    date: '2026-12-22',
    items: [
      {
        id: 'resistors', group: 'tools', show: '#/drills/resistor',
        title: { en: 'Read the colours of a resistor', de: 'Lies die Farben eines Widerstands' },
        en: ['Read the bands or pick them for a value. Look up tells you the value of a real one.'],
        de: ['Lies die Ringe oder wähl sie zu einem Wert. „Nachschlagen“ nennt dir den Wert eines echten Widerstands.']
      }
    ]
  },
  {
    version: '1.47.0',
    date: '2026-12-22',
    items: [
      {
        id: 'my-cards', group: 'learning', picture: 'decks', show: '#/my-cards',
        title: { en: 'Write your own flashcards', de: 'Schreib eigene Karteikarten' },
        en: ['Each card comes back shortly before you would forget it, with at most 20 new ones a day.'],
        de: ['Jede Karte kommt wieder, kurz bevor du sie vergisst, höchstens 20 neue am Tag.']
      }
    ]
  },
  {
    version: '1.44.0',
    date: '2026-12-22',
    items: [
      {
        id: 'focus', group: 'tools', show: '#/focus',
        title: { en: 'A timer for studying', de: 'Ein Timer fürs Lernen' },
        en: ['Study for 15 to 60 minutes, then take a break. It keeps going while the app is closed.'],
        de: ['Lern 15 bis 60 Minuten, dann mach Pause. Er läuft weiter, auch wenn die App zu ist.']
      }
    ]
  },
  {
    version: '1.42.0',
    date: '2026-12-21',
    items: [
      {
        id: 'more-tests', group: 'tests', show: '#/tests',
        title: { en: 'Shorter tests too', de: 'Auch kürzere Tests' },
        en: ['A short IQ test, and tests for figures, spatial sense and memory. Each says how precise it is before you start.'],
        de: ['Ein kurzer IQ-Test und Tests für Figuren, räumliches Denken und Gedächtnis. Jeder sagt vorher, wie genau er ist.']
      }
    ]
  },
  {
    version: '1.41.0',
    date: '2026-12-21',
    items: [
      {
        id: 'iq-test', group: 'tests', big: true, picture: 'mastery', show: '#/tests/iq',
        title: { en: 'Take an IQ test', de: 'Mach einen IQ-Test' },
        en: ['Five parts with a break after each: reasoning, numbers, spatial sense, memory and words.', 'The result comes with the range it most likely falls in.'],
        de: ['Fünf Teile mit Pause nach jedem: Logik, Zahlen, räumliches Denken, Gedächtnis und Wörter.', 'Zum Ergebnis gehört der Bereich, in dem es am wahrscheinlichsten liegt.']
      }
    ]
  }
];

const parts = (list: readonly Release[]): NewsItem[] => list.flatMap((r) => r.items);

/** Everything newer than the version last seen, newest first. */
export const newsSince = (seen: string, list: readonly Release[] = NEWS): NewsItem[] => parts(list.filter((r) => compareVersions(r.version, seen) > 0));

/** With this many or fewer, each gets a card. */
export const ALL_AS_CARDS = 8;
const MOST_CARDS = 6;
const FEWEST_CARDS = 3;

export interface NewsLayout {
  cards: NewsItem[];
  groups: { group: NewsGroup; items: NewsItem[] }[];
}

/** A few with a picture, the rest as rows sorted by what they are about. */
export function layNews(items: readonly NewsItem[]): NewsLayout {
  if (items.length <= ALL_AS_CARDS) return { cards: [...items.filter((x) => x.big), ...items.filter((x) => !x.big)], groups: [] };
  const big = items.filter((x) => x.big).slice(0, MOST_CARDS);
  // Too few big ones: the newest that can be shown fill up.
  const more = items.filter((x) => !big.includes(x) && x.show).slice(0, Math.max(0, FEWEST_CARDS - big.length));
  const cards = items.filter((x) => big.includes(x) || more.includes(x));
  const rest = items.filter((x) => !cards.includes(x));
  return { cards, groups: NEWS_GROUPS.map((group) => ({ group, items: rest.filter((x) => x.group === group) })).filter((g) => g.items.length > 0) };
}

export interface NewsDay {
  date: string;
  cards: NewsItem[];
  rows: NewsItem[];
}

/** All of it by date, with a picture for the first big ones of a day. */
export function newsByDay(list: readonly Release[] = NEWS): NewsDay[] {
  return [...new Set(list.map((r) => r.date))].map((date) => {
    const items = parts(list.filter((r) => r.date === date));
    const cards = items.filter((x) => x.big).slice(0, 4);
    return { date, cards, rows: items.filter((x) => !cards.includes(x)) };
  });
}
