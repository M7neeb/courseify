// The decks that come with the app, by name only. Their cards are in readyDecks.ts, which loads when one is opened.

export interface ReadyInfo {
  id: string;
  /** School subject, for its colour and picture. */
  subject: string;
  n: number;
  de: string;
  en: string;
  about: { de: string; en: string };
}

/** The one a deck of this name was made from. */
export const readyOf = (deck: string): ReadyInfo | undefined => READY.find((r) => r.de === deck || r.en === deck);

export const READY: readonly ReadyInfo[] = [
  { id: 'linking', subject: 'Englisch', n: 30, de: 'Englisch: Verbindungswörter', en: 'English: Linking words', about: { de: 'However, therefore, in contrast to: für Comment und Summary.', en: 'However, therefore, in contrast to: for comments and summaries.' } },
  { id: 'operators', subject: 'Englisch', n: 25, de: 'Englisch: Was die Aufgabe verlangt', en: 'English: What the task asks for', about: { de: 'Outline, assess, comment on: die Operatoren der Klausur.', en: 'Outline, assess, comment on: the verbs in exam tasks.' } },
  { id: 'charts', subject: 'Englisch', n: 28, de: 'Englisch: Diagramme beschreiben', en: 'English: Describing charts', about: { de: 'Steigen, sinken, ausmachen: alles für die Grafikbeschreibung.', en: 'Increase, decrease, account for: everything for a chart.' } },
  { id: 'emails', subject: 'Englisch', n: 28, de: 'Englisch: Geschäftliche E-Mails', en: 'English: Business e-mails', about: { de: 'Anfrage, Bestellung, Beschwerde und die richtigen Floskeln.', en: 'Enquiry, order, complaint and the right phrases.' } },
  { id: 'job', subject: 'Englisch', n: 30, de: 'Englisch: Beruf und Bewerbung', en: 'English: Jobs and applications', about: { de: 'Vom Anschreiben bis zur Kündigung.', en: 'From the cover letter to handing in your notice.' } },
  { id: 'business', subject: 'Englisch', n: 30, de: 'Englisch: Wirtschaft', en: 'English: Business', about: { de: 'Angebot, Umsatz, Vertrag, Filiale.', en: 'Supply, revenue, contract, branch.' } },
  { id: 'computers', subject: 'Englisch', n: 34, de: 'Englisch: Computer und Netzwerke', en: 'English: Computers and networks', about: { de: 'Technisches Englisch für IT.', en: 'Technical English for IT.' } },
  { id: 'workshop', subject: 'Englisch', n: 34, de: 'Englisch: Strom und Werkstatt', en: 'English: Electricity and workshop', about: { de: 'Technisches Englisch für Elektrotechnik.', en: 'Technical English for electronics.' } },
  { id: 'environment', subject: 'Englisch', n: 30, de: 'Englisch: Umwelt und Energie', en: 'English: Environment and energy', about: { de: 'Klimawandel, Rohstoffe, erneuerbare Energie.', en: 'Climate change, resources, renewable energy.' } },
  { id: 'society', subject: 'Englisch', n: 30, de: 'Englisch: Medien und Gesellschaft', en: 'English: Media and society', about: { de: 'Wörter für Diskussionen und Comments.', en: 'Words for discussions and comments.' } },
  { id: 'false-friends', subject: 'Englisch', n: 32, de: 'Englisch: Falsche Freunde', en: 'English: False friends', about: { de: 'Wörter, die deutsch klingen und etwas anderes heißen.', en: 'Words that look German and mean something else.' } },
  { id: 'devices', subject: 'Deutsch', n: 28, de: 'Deutsch: Stilmittel', en: 'German: Rhetorical devices', about: { de: 'Von Alliteration bis Synästhesie, mit Erklärung.', en: 'From alliteration to synaesthesia, explained in German.' } },
  { id: 'tasks', subject: 'Deutsch', n: 18, de: 'Deutsch: Operatoren', en: 'German: Exam verbs', about: { de: 'Erörtern, erläutern, beurteilen: was genau verlangt ist.', en: 'What each task verb in a German exam asks for.' } },
  { id: 'foreign-words', subject: 'Deutsch', n: 28, de: 'Deutsch: Fremdwörter', en: 'German: Foreign words', about: { de: 'Ambivalent, plausibel, marginal: für Texte und Analysen.', en: 'Educated words for texts and analyses.' } },
  { id: 'abbreviations', subject: 'Informatik', n: 38, de: 'IT: Abkürzungen', en: 'IT: Abbreviations', about: { de: 'DHCP, NAT, RAID: wofür die Buchstaben stehen.', en: 'DHCP, NAT, RAID: what the letters stand for.' } },
  { id: 'ports', subject: 'Netzwerke', n: 20, de: 'Netzwerke: Ports', en: 'Networks: Ports', about: { de: 'Welcher Dienst auf welchem Port läuft.', en: 'Which service runs on which port.' } },
  { id: 'units', subject: 'Physik', n: 24, de: 'Physik: Größen und Einheiten', en: 'Physics: Quantities and units', about: { de: 'Kraft in Newton, Ladung in Coulomb, Kapazität in Farad.', en: 'Force in newtons, charge in coulombs. The cards are in German.' } },
  { id: 'economy', subject: 'Wirtschaft', n: 30, de: 'Wirtschaft: Grundbegriffe', en: 'Business: Basic terms', about: { de: 'Deckungsbeitrag, Liquidität, Skonto, Tarifvertrag.', en: 'Basic business terms, explained in German.' } }
];
