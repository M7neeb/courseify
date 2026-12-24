// The courses that come with the app, one entry per file in courses/ (the file is `<id>.json`).
// Plain data so the unit tests can check it against the files: a course file without an entry here,
// or an entry whose title, version or lesson count no longer matches its file, fails `npm test`.

export interface CatalogInfo {
  id: string;
  title: string;
  subject: string;
  summary: string;
  /** Matches the course's own `version`; a newer one offers an update that keeps progress. */
  version: string;
  lessons: number;
}

export const CATALOG_INFO: CatalogInfo[] = [
  {
    id: 'chess-to-1000',
    title: 'Chess: from improver to 1000',
    subject: 'Chess',
    summary: 'Stop losing pieces, win material with forks, pins and skewers, learn the mating patterns and the endgames, and play it all out on the board. 118 puzzles from real games.',
    version: '1.0',
    lessons: 17
  },
  {
    id: 'mathe-funktionen',
    title: 'Mathe: Funktionen von der Geraden bis zur Exponentialfunktion',
    subject: 'Mathematik',
    summary: 'Geraden, Parabeln, pq-Formel und Exponentialfunktionen bis zum Logarithmus: mit Graphen zum Verschieben, durchgerechneten Beispielen und einer ganzen Prüfungsaufgabe am Stück. Fürs Fachabitur.',
    version: '1.0',
    lessons: 19
  },
  {
    id: 'physik-mechanik-waerme',
    title: 'Physik: Bewegung, Kraft, Energie und Wärme',
    subject: 'Physik',
    summary: 'Einheiten und Umstellen, Bewegung und Bremsweg, Newton, Reibung und Hebel, Energie und Leistung, Druck und Wärme. Mit durchgerechneten Beispielen, endlosen Übungen und einer ganzen Prüfungsaufgabe.',
    version: '1.0',
    lessons: 22
  },
  {
    id: 'deutsch-schreiben-analysieren',
    title: 'Deutsch: Rechtschreibung, Erörterung und Textanalyse',
    subject: 'Deutsch',
    summary: 'das und dass, Kommas, indirekte Rede, dann Sachtexte analysieren, Erörterungen aufbauen, Gedichte, Dramen und Erzählungen deuten und die Klausur einteilen. Mit Beispielen zum Abschauen.',
    version: '1.0',
    lessons: 22
  },
  {
    id: 'englisch-grammatik-schreiben',
    title: 'Englisch: Grammatik und Texte fürs Fachabitur',
    subject: 'Englisch',
    summary: 'Zeiten, if-Sätze, Passiv, indirekte Rede, false friends und die Texte aus der Klausur: summary, comment, Grafik und formelle E-Mail, mit 144 Fragen.',
    version: '1.0',
    lessons: 20
  },
  {
    id: 'netzwerke-grundlagen',
    title: 'Netzwerke: vom Kabel bis zum Subnetz',
    subject: 'Netzwerke',
    summary: 'Switch und Router, OSI-Modell, IPv4 und Subnetze, DHCP, DNS, Ports, IPv6, WLAN und Fehlersuche. Mit vielen gerechneten Adressen und einem Firmennetz, das du selbst aufteilst.',
    version: '1.0',
    lessons: 15
  },
  {
    id: 'it-systeme-zahlen-einheiten',
    title: 'IT-Systeme: EVA-Modell, Einheiten und Zahlensysteme',
    subject: 'IT-Systeme',
    summary: 'Hardware und Software, das erweiterte EVA-Modell mit Schnittstellen, Bit und Byte, KiB gegen KB, Dual, Dezimal und Hex in alle Richtungen, Bitbedarf, Datenraten und Übertragungszeiten, dazu SSD und HDD.',
    version: '1.1',
    lessons: 19
  },
  {
    id: 'hardware-datendarstellung',
    title: 'Hardware und Datendarstellung: Geräte, Zweierkomplement und ASCII',
    subject: 'IT-Systeme',
    summary: 'Tastatur, Maus, Scanner, Drucker und Plotter, dazu negative Dualzahlen im Zweierkomplement und der ASCII-Code mit Hexadezimalzahlen. Mit durchgerechneten Aufgaben.',
    version: '1.0',
    lessons: 27
  },
  {
    id: 'softwareentwicklung-vorgehensmodelle-gui',
    title: 'Softwareentwicklung: Phasen, Vorgehensmodelle und GUI-Gestaltung',
    subject: 'Softwareentwicklung',
    summary: 'Phasen und Dokumente, Wasserfall, Prototyping, Spiral, V-Modell, XP und Scrum im Vergleich, dazu GUI-Entwürfe, Software-Ergonomie, die sieben Grundsätze der Dialoggestaltung und die acht goldenen Regeln. Mit vielen Szenarien zum Anwenden.',
    version: '1.1',
    lessons: 24
  },
  {
    id: 'elektrotechnik-leistung-leitungen',
    title: 'Elektrotechnik: Leistung, Effektivwert und Leitungsdimensionierung',
    subject: 'Elektrotechnik',
    summary: 'Spannung, Strom und Widerstand, Gleichungen umstellen, Leistung, Arbeit, Wirkungsgrad und Stromkosten, Sinusspannung und Effektivwert, Leiterwiderstand und Reihenschaltung, Leitungen, Verlegearten und LS-Schalter, dazu die komplette Leitungsdimensionierung mit Korrekturfaktoren und Spannungsfall. Jede Lektion hat ein Video, das an wichtigen Stellen anhält und eine Frage stellt.',
    version: '1.3',
    lessons: 24
  },
  {
    id: 'elektrotechnik-gesamtwiederholung',
    title: 'Elektrotechnik: Gesamtwiederholung mit Probetest',
    subject: 'Elektrotechnik',
    summary: 'Alles aus Elektrotechnik auf einer Seite: ein Gesamtvideo in sechs Teilen, das anhält und nachfragt, ein Video zum Formelnmerken mit Eselsbrücken, Merkzettel mit den Namen vom Merkschema, Aufgaben mit Lösungsweg und ein Probetest mit neuen Zahlen.',
    version: '1.1',
    lessons: 15
  },
  {
    id: 'hardware-datendarstellung-uebung',
    title: 'Hardware und Datendarstellung: Übungsaufgaben mit Lösungsweg',
    subject: 'Hardware',
    summary: '17 typische Aufgaben zu Eingabegeräten, Druckern, Farben, Zweierkomplement, ASCII und Hexadezimal. Zu jeder Aufgabe: so gehst du vor, dann die vollständige Lösung. Zum Schluss eine Runde mit neuen Zahlen.',
    version: '1.0',
    lessons: 4
  },
  {
    id: 'softwareentwicklung-kompakt',
    title: 'Softwareentwicklung kompakt: Regeln und Vorgehensmodelle anwenden',
    subject: 'Softwareentwicklung',
    summary: 'Die acht goldenen Regeln, die sieben Grundsätze der Benutzbarkeit und die Wahl des Vorgehensmodells in einer Sitzung, mit Antwortschema und einem Probetest aus Szenarien.',
    version: '1.1',
    lessons: 4
  },
  {
    id: 'datenbanken-erm',
    title: 'Datenbanken: ER-Modell, Schlüssel und Tabellen',
    subject: 'Datenbanken',
    summary: 'Primär- und Fremdschlüssel, Kardinalitäten, ER-Diagramme zeichnen, vom Text zum ERD, vom ERD zu Tabellen, Datentypen, CREATE TABLE und Fehler in Tabellen finden. Mit vollständig gelösten Szenarien.',
    version: '1.1',
    lessons: 20
  },
  {
    id: 'elektrotechnik-grundlagen',
    title: 'Elektrotechnik: Strom, Leistung und Wechselspannung',
    subject: 'Elektrotechnik',
    summary: 'SI-Präfixe, Arbeitsstättenverordnung, Ohmsches Gesetz, Leiterwiderstand, Reihen- und Parallelschaltung, Leistung, Wirkungsgrad, Arbeit, Stromkosten und sinusförmige Wechselspannung. Mit vielen durchgerechneten Aufgaben.',
    version: '1.2',
    lessons: 23
  },
  {
    id: 'et-kompakt-praefixe-arbstaettv-sinus',
    title: 'Elektrotechnik kompakt: SI-Präfixe, Arbeitsstättenverordnung und Sinus',
    subject: 'Elektrotechnik',
    summary: 'Kurz und gezielt für die Arbeit: SI-Präfixe sicher umrechnen, Arbeitsstättenverordnung mit Pflichten, Richtwerten und Sicherheitszeichen, Sinusfunktion mit Augenblickswerten, Arkussinus, Phase und Effektivwert. Mit Spickzettel zum Schluss.',
    version: '1.1',
    lessons: 11
  },
  {
    id: 'pflichtenheft',
    title: 'Das Pflichtenheft verstehen',
    subject: 'Softwareentwicklung',
    summary: 'Was ein Pflichtenheft ist, wie es sich vom Lastenheft unterscheidet, seine sieben Kapitel und wie man Anforderungen richtig zuordnet, Satz für Satz an einem echten Gesprächsprotokoll.',
    version: '1.0',
    lessons: 11
  },
  {
    id: 'sql-detektiv',
    title: 'SQL-Detektiv: Der Fall des Blauen Kristalls',
    subject: 'Datenbanken',
    summary: 'SQL lernen in einer Detektivgeschichte: SELECT, WHERE, ORDER BY, Zählen, GROUP BY und JOIN. Du schreibst echte Abfragen in der App, ohne Installation und ohne Internet.',
    version: '1.0',
    lessons: 7
  },
  {
    id: 'programmieren-grundlagen',
    title: 'Programmieren: Pseudocode und Python',
    subject: 'Programmieren',
    summary: 'Variablen, Verzweigungen, Schleifen, Listen und Funktionen: erst mit Ablauftabellen und Pseudocode, dann in echtem Python, das du direkt in der App schreibst und testest.',
    version: '1.0',
    lessons: 8
  },
  {
    id: 'linux-kommandozeile',
    title: 'Linux: Die Kommandozeile von Grund auf',
    subject: 'Betriebssysteme',
    summary: 'pwd, ls, cd, cat, mkdir, cp, mv, rm, echo und Dateirechte, geübt in einem kleinen Terminal mit eigenem Dateibaum, in dem nichts kaputtgehen kann.',
    version: '1.0',
    lessons: 7
  },
  {
    id: 'it-sicherheit-grundlagen',
    title: 'IT-Sicherheit: Schutzziele, Phishing und Passwörter',
    subject: 'IT-Sicherheit',
    summary: 'Schutzziele nach BSI, Malware und Social Engineering, Phishing erkennen, Passwörter und zweiter Faktor, Hashes und Verschlüsselung, Backup, WLAN und Datenschutz. Mit Hash-Labor und Passwort-Prüfung.',
    version: '1.0',
    lessons: 7
  },
  {
    id: 'ap1-wiso-rechnen',
    title: 'Wirtschaft und Rechnen: Prozent, Netzplan, Kosten und Ausbildungsrecht',
    subject: 'Wirtschaft',
    summary: 'Prozent und Mehrwertsteuer, Dreisatz, Rabatt und Skonto, Zinsen, Netzplan mit kritischem Weg, Amortisation, Gewinnschwelle, Ausbildungsvertrag und Sozialversicherung. Mit Netzplan-Rechner.',
    version: '1.0',
    lessons: 8
  }
];
