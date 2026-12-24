// The cards of the decks that come with the app: front | back. Several answers are split by a comma, a note
// in brackets is not asked for. Decks marked `oneWay` show an explanation and ask for its term.

import type { CardText } from './ownCards.ts';

interface Words {
  voice?: string;
  backVoice?: string;
  oneWay?: true;
  text: string;
}

const EN = { voice: 'en-GB', backVoice: 'de-DE' } as const;

const DECKS: Record<string, Words> = {
  linking: { ...EN, text: `
firstly | erstens
in addition | zusätzlich
furthermore | darüber hinaus
besides | außerdem
however | jedoch, allerdings
nevertheless | trotzdem, dennoch
although | obwohl
despite | trotz
whereas | während, wohingegen
on the one hand | einerseits
on the other hand | andererseits
therefore | deshalb, daher
as a result | infolgedessen
consequently | folglich
because of | wegen
due to | aufgrund
for example | zum Beispiel
such as | wie etwa
in contrast to | im Gegensatz zu
compared with | verglichen mit
in my opinion | meiner Meinung nach
in conclusion | abschließend
to sum up | zusammenfassend
in other words | anders gesagt
above all | vor allem
in general | im Allgemeinen
at first glance | auf den ersten Blick
in the long run | auf lange Sicht, langfristig
unless | es sei denn
instead of | anstatt, anstelle von` },
  operators: { ...EN, text: `
(to) describe | beschreiben
(to) outline | in Grundzügen darstellen
(to) summarize | zusammenfassen
(to) point out | herausstellen, aufzeigen
(to) state | darlegen, angeben
(to) explain | erklären
(to) analyse | analysieren
(to) examine | untersuchen, prüfen
(to) compare | vergleichen
(to) contrast | gegenüberstellen
(to) characterize | charakterisieren
(to) illustrate | veranschaulichen
(to) interpret | deuten, interpretieren
(to) comment on | Stellung nehmen zu
(to) discuss | erörtern, diskutieren
(to) assess | einschätzen
(to) evaluate | bewerten, beurteilen
(to) justify | begründen, rechtfertigen
(to) refer to | sich beziehen auf
(to) quote | zitieren
(to) mention | erwähnen
(to) define | definieren
(to) conclude | schlussfolgern
(to) support | stützen, belegen
(to) suggest | vorschlagen` },
  charts: { ...EN, text: `
pie chart | Kreisdiagramm, Tortendiagramm
bar chart | Balkendiagramm, Säulendiagramm
line graph | Liniendiagramm
table | Tabelle
share | Anteil
percentage | Prozentsatz
figure | Zahl
amount | Menge
(to) increase | zunehmen, steigen
(to) decrease | abnehmen, sinken
(to) double | sich verdoppeln
(to) remain stable | stabil bleiben
(to) fluctuate | schwanken
(to) reach a peak | einen Höchststand erreichen
(to) account for | ausmachen
significantly | deutlich, erheblich
slightly | leicht, geringfügig
steadily | stetig
approximately | ungefähr, etwa
majority | Mehrheit
minority | Minderheit
one in three | jeder Dritte
twice as many as | doppelt so viele wie
source | Quelle
survey | Umfrage
trend | Entwicklung, Trend
forecast | Prognose, Vorhersage
average | Durchschnitt` },
  emails: { ...EN, text: `
Dear Sir or Madam | Sehr geehrte Damen und Herren
Yours sincerely | Mit freundlichen Grüßen
enquiry | Anfrage
offer | Angebot
order | Bestellung
delivery | Lieferung
invoice | Rechnung
attachment | Anhang
(to) attach | anhängen
(to) confirm | bestätigen
(to) cancel | stornieren, absagen
complaint | Beschwerde, Reklamation
(to) apologize for | sich entschuldigen für
delay | Verzögerung, Verspätung
(to) look forward to | sich freuen auf
(to) appreciate | zu schätzen wissen
(to) enquire about | sich erkundigen nach
regarding | bezüglich
as soon as possible | so bald wie möglich
further information | weitere Informationen
(to) let someone know | jemandem Bescheid geben
appointment | Termin
available | verfügbar, erhältlich
deadline | Frist
terms of payment | Zahlungsbedingungen
discount | Rabatt, Preisnachlass
on behalf of | im Namen von
according to | laut, gemäß` },
  job: { ...EN, text: `
application | Bewerbung
(to) apply for | sich bewerben um
cover letter | Anschreiben
CV | Lebenslauf
job interview | Vorstellungsgespräch
vacancy | offene Stelle, freie Stelle
employer | Arbeitgeber
employee | Arbeitnehmer, Angestellter
apprenticeship | Ausbildung, Lehre
trainee | Auszubildender, Azubi
internship | Praktikum
work experience | Berufserfahrung
qualification | Qualifikation, Abschluss
skill | Fähigkeit
strength | Stärke
weakness | Schwäche
reliable | zuverlässig
punctual | pünktlich
hard-working | fleißig
responsible for | verantwortlich für
salary | Gehalt
wage | Lohn
shift | Schicht
overtime | Überstunden
full-time | Vollzeit
part-time | Teilzeit
(to) hire | einstellen
(to) dismiss | entlassen
(to) resign | kündigen
trade union | Gewerkschaft` },
  business: { ...EN, text: `
supply and demand | Angebot und Nachfrage
revenue | Umsatz, Erlös
profit | Gewinn
loss | Verlust
costs | Kosten
tax | Steuer
interest rate | Zinssatz
loan | Kredit, Darlehen
debt | Schulden
customer | Kunde
competitor | Konkurrent, Mitbewerber
competition | Wettbewerb, Konkurrenz
market share | Marktanteil
wholesale | Großhandel
retail | Einzelhandel
manufacturer | Hersteller
supplier | Lieferant
warehouse | Lager
goods | Waren
headquarters | Hauptsitz, Zentrale
branch | Filiale, Zweigstelle
subsidiary | Tochtergesellschaft
shareholder | Aktionär
bankruptcy | Insolvenz, Konkurs
investment | Investition
advertising | Werbung
purchase | Kauf, Einkauf
contract | Vertrag
agreement | Vereinbarung
fee | Gebühr` },
  computers: { ...EN, text: `
device | Gerät
hard drive | Festplatte
power supply | Netzteil
motherboard | Hauptplatine
memory | Arbeitsspeicher
screen | Bildschirm
keyboard | Tastatur
printer | Drucker
plug | Stecker
socket | Steckdose, Buchse
wireless | drahtlos, kabellos
bandwidth | Bandbreite
(to) download | herunterladen
(to) upload | hochladen
(to) update | aktualisieren
(to) delete | löschen
(to) save | speichern
(to) back up | sichern
file | Datei
folder | Ordner
spreadsheet | Tabellenkalkulation
data protection | Datenschutz
encryption | Verschlüsselung
password | Passwort, Kennwort
access | Zugriff, Zugang
user account | Benutzerkonto
malware | Schadsoftware
vulnerability | Schwachstelle, Sicherheitslücke
bug | Programmfehler
(to) troubleshoot | Fehler suchen und beheben
loop | Schleife
query | Abfrage
operating system | Betriebssystem
(to) run a program | ein Programm ausführen` },
  workshop: { ...EN, text: `
voltage | Spannung
current | Strom, Stromstärke
resistance | elektrischer Widerstand
resistor | Widerstand (Bauteil)
power | Leistung
capacitor | Kondensator
coil | Spule
circuit | Stromkreis, Schaltung
series circuit | Reihenschaltung
parallel circuit | Parallelschaltung
switch | Schalter
fuse | Schmelzsicherung, Sicherung
circuit breaker | Leitungsschutzschalter
earth wire | Schutzleiter
live wire | Außenleiter
neutral wire | Neutralleiter
short circuit | Kurzschluss
alternating current | Wechselstrom
direct current | Gleichstrom
wire | Draht
insulation | Isolierung
transformer | Transformator
power cut | Stromausfall
tool | Werkzeug
screwdriver | Schraubendreher, Schraubenzieher
pliers | Zange
drill | Bohrmaschine, Bohrer
soldering iron | Lötkolben
(to) solder | löten
gloves | Handschuhe
safety goggles | Schutzbrille
(to) measure | messen
electric shock | Stromschlag
maintenance | Wartung, Instandhaltung` },
  environment: { ...EN, text: `
climate change | Klimawandel
global warming | Erderwärmung
greenhouse gas | Treibhausgas
emissions | Emissionen, Ausstoß
fossil fuels | fossile Brennstoffe
renewable energy | erneuerbare Energie
solar panel | Solarmodul
wind turbine | Windrad, Windkraftanlage
power station | Kraftwerk
nuclear power | Kernenergie, Atomkraft
sustainable | nachhaltig
waste | Abfall, Müll
(to) recycle | wiederverwerten
(to) reduce | verringern, reduzieren
(to) pollute | verschmutzen
environment | Umwelt
environmentally friendly | umweltfreundlich
drought | Dürre
flood | Überschwemmung, Flut
sea level | Meeresspiegel
species | Art (Tiere, Pflanzen)
endangered | gefährdet, vom Aussterben bedroht
deforestation | Abholzung
carbon footprint | CO2-Fußabdruck
consumption | Verbrauch
resource | Rohstoff, Ressource
(to) save energy | Energie sparen
public transport | öffentliche Verkehrsmittel
packaging | Verpackung
plastic bag | Plastiktüte` },
  society: { ...EN, text: `
influence | Einfluss
privacy | Privatsphäre
addiction | Sucht
(to) share | teilen
advertisement | Anzeige, Werbung
fake news | Falschmeldungen
freedom of speech | Redefreiheit, Meinungsfreiheit
society | Gesellschaft
equality | Gleichberechtigung, Gleichheit
prejudice | Vorurteil
diversity | Vielfalt
immigration | Einwanderung
refugee | Flüchtling
poverty | Armut
wealth | Reichtum, Wohlstand
education | Bildung
generation gap | Generationenkonflikt
(to) vote | wählen, abstimmen
election | Wahl
government | Regierung
law | Gesetz
right | Recht
duty | Pflicht
violence | Gewalt
peace | Frieden
volunteer | Freiwilliger, Ehrenamtlicher
(to) protest | demonstrieren, protestieren
artificial intelligence | künstliche Intelligenz
automation | Automatisierung
(to) replace | ersetzen` },
  'false-friends': { ...EN, text: `
(to) become | werden (nicht „bekommen“)
actual | tatsächlich (nicht „aktuell“)
eventually | schließlich (nicht „eventuell“)
sensible | vernünftig (nicht „sensibel“)
sympathetic | mitfühlend (nicht „sympathisch“)
brave | mutig (nicht „brav“)
chef | Koch (nicht „Chef“)
gift | Geschenk (nicht „Gift“)
handy | praktisch (nicht „Handy“)
gymnasium | Turnhalle (nicht „Gymnasium“)
(to) spend | ausgeben, verbringen (nicht „spenden“)
mist | Nebel (nicht „Mist“)
rent | Miete (nicht „Rente“)
preservative | Konservierungsstoff (nicht „Präservativ“)
recipe | Kochrezept
prescription | ärztliches Rezept
wall | Wand, Mauer (nicht „Wall“)
warehouse | Lagerhalle (nicht „Warenhaus“)
map | Landkarte (nicht „Mappe“)
novel | Roman (nicht „Novelle“)
physician | Arzt (nicht „Physiker“)
fabric | Stoff (nicht „Fabrik“)
billion | Milliarde (nicht „Billion“)
trillion | Billion (nicht „Trillion“)
(to) overhear | zufällig mithören (nicht „überhören“)
(to) oversee | beaufsichtigen (nicht „übersehen“)
(to) wander | umherstreifen (nicht „wandern“)
(to) irritate | ärgern, reizen (nicht „irritieren“)
sea | Meer (nicht „See“)
lake | der See (nicht „Lake“)
undertaker | Bestatter (nicht „Unternehmer“)
who | wer (nicht „wo“)` },
  devices: { oneWay: true, text: `
Benachbarte Wörter beginnen mit demselben Laut: „Milch macht müde Männer munter“ | Alliteration
Bildhafter Ausdruck ohne „wie“: „Er ist ein Fuchs“ | Metapher
Bild mit „wie“ oder „als“: „stark wie ein Löwe“ | Vergleich
Dinge oder Tiere handeln wie Menschen: „Die Sonne lacht“ | Personifikation
Starke Übertreibung: „Ich habe es dir tausendmal gesagt“ | Hyperbel
Mehrere Sätze oder Verse beginnen mit denselben Wörtern | Anapher
Mehrere Sätze oder Verse enden mit denselben Wörtern | Epipher
Unvollständiger Satz, in dem Wörter fehlen: „Je früher, desto besser“ | Ellipse
Frage, auf die niemand eine Antwort erwartet | rhetorische Frage
Das Gegenteil von dem sagen, was man meint: „Na toll!“ | Ironie
Beschönigender Ausdruck: „entschlafen“ für „sterben“ | Euphemismus
Gegensätze stehen sich gegenüber: „Himmel und Hölle“ | Antithese
Zwei Begriffe, die sich widersprechen, werden verbunden: „bittersüß“ | Oxymoron
Aufeinanderfolgende Sätze sind gleich gebaut | Parallelismus
Satzglieder stehen über Kreuz: „Die Kunst ist lang, und kurz ist unser Leben“ | Chiasmus
Steigerung in mehreren Stufen: „Ich kam, sah und siegte“ | Klimax
Die übliche Wortstellung ist umgedreht: „Groß war die Freude“ | Inversion
Ein Gegenstand steht für etwas Abstraktes: die Taube für den Frieden | Symbol
Neu gebildetes Wort | Neologismus
Lautmalerei: „Kuckuck“, „zischen“ | Onomatopoesie
Etwas wird überflüssig doppelt gesagt: „weißer Schimmel“ | Pleonasmus
Bejahung durch Verneinung des Gegenteils: „nicht schlecht“ | Litotes
Verschiedene Sinne werden vermischt: „schreiende Farben“ | Synästhesie
Etwas Abstraktes tritt als Figur auf: der Tod als Sensenmann | Allegorie
Der Satz läuft über das Ende des Verses hinaus | Enjambement
Mehrere Begriffe werden gehäuft: „Nun ruhen alle Wälder, Vieh, Menschen, Städt und Felder“ | Akkumulation
Ein Teil steht für das Ganze: „ein Dach über dem Kopf“ | Pars pro toto
Abwesende Personen oder Dinge werden feierlich angeredet: „O Schicksal!“ | Apostrophe` },
  tasks: { oneWay: true, text: `
Informationen ohne Erklärung aufzählen | nennen
Merkmale mit eigenen Worten genau wiedergeben, ohne zu werten | beschreiben
Das Wichtigste knapp in eigenen Worten wiedergeben | zusammenfassen
Inhalt, Aufbau und Sprache untersuchen und ihre Wirkung zeigen | analysieren
Einen Sachverhalt mit Beispielen und Zusatzinformationen verständlich machen | erläutern
Ursachen und Zusammenhänge darlegen, sodass man versteht, warum etwas so ist | erklären
Gemeinsamkeiten und Unterschiede herausarbeiten | vergleichen
Einen literarischen Text deuten und die Deutung am Text belegen | interpretieren
Gründe dafür und dagegen abwägen und zu einem begründeten Urteil kommen | erörtern
Die eigene Meinung zu einer Frage begründet darlegen | Stellung nehmen
Mit Fachwissen und festen Kriterien ein sachliches Urteil fällen | beurteilen
Nach eigenen Wertmaßstäben urteilen und diese offenlegen | bewerten
Eine Aussage durch Argumente oder Belege stützen | begründen
Etwas in einen größeren Zusammenhang stellen | einordnen
Eine Figur mit Eigenschaften, Verhalten und Beziehungen darstellen | charakterisieren
Eine Aussage an Fakten oder am Text messen | überprüfen
Einen Sachverhalt nur in groben Zügen darstellen | skizzieren
Ein Konzept in seinen wesentlichen Zügen erstellen | entwerfen` },
  'foreign-words': { text: `
ambivalent | zwiespältig
plausibel | einleuchtend
adäquat | angemessen
evident | offensichtlich
explizit | ausdrücklich
kohärent | zusammenhängend
konträr | gegensätzlich
marginal | nebensächlich, unbedeutend
obsolet | veraltet, überholt
rational | vernünftig
restriktiv | einschränkend
signifikant | bedeutsam, wesentlich
subtil | feinsinnig, unterschwellig
suggerieren | einreden
trivial | alltäglich, banal
universell | allgemeingültig, umfassend
diskreditieren | in Verruf bringen
kompensieren | ausgleichen
legitim | berechtigt, rechtmäßig
prägnant | kurz und treffend
redundant | überflüssig
revidieren | überarbeiten, korrigieren
sukzessive | nach und nach, schrittweise
stagnieren | stillstehen, stocken
initiieren | in Gang setzen, anstoßen
fundiert | gut begründet
heterogen | uneinheitlich
homogen | einheitlich` },
  abbreviations: { text: `
CPU | Central Processing Unit
RAM | Random Access Memory
SSD | Solid State Drive
GPU | Graphics Processing Unit
USB | Universal Serial Bus
LAN | Local Area Network
WLAN | Wireless Local Area Network
WAN | Wide Area Network
VLAN | Virtual Local Area Network
VPN | Virtual Private Network
IP | Internet Protocol
TCP | Transmission Control Protocol
UDP | User Datagram Protocol
DHCP | Dynamic Host Configuration Protocol
DNS | Domain Name System
NAT | Network Address Translation
ARP | Address Resolution Protocol
ICMP | Internet Control Message Protocol
HTTP | Hypertext Transfer Protocol
HTTPS | Hypertext Transfer Protocol Secure
FTP | File Transfer Protocol
SSH | Secure Shell
SMTP | Simple Mail Transfer Protocol
IMAP | Internet Message Access Protocol
MAC | Media Access Control
URL | Uniform Resource Locator
HTML | Hypertext Markup Language
CSS | Cascading Style Sheets
XML | Extensible Markup Language
SQL | Structured Query Language
API | Application Programming Interface
IDE | Integrated Development Environment
UML | Unified Modeling Language
RAID | Redundant Array of Independent Disks
USV | unterbrechungsfreie Stromversorgung
DSGVO | Datenschutz-Grundverordnung
OOP | objektorientierte Programmierung
2FA | Zwei-Faktor-Authentifizierung` },
  ports: { text: `
FTP | 21
SSH | 22
Telnet | 23
SMTP | 25
DNS | 53
DHCP (Server) | 67
TFTP | 69
HTTP | 80
POP3 | 110
NTP | 123
IMAP | 143
SNMP | 161
LDAP | 389
HTTPS | 443
SMB | 445
IMAPS | 993
POP3S | 995
MySQL | 3306
RDP | 3389
PostgreSQL | 5432` },
  units: { text: `
Länge | Meter (m)
Masse | Kilogramm (kg)
Zeit | Sekunde (s)
Stromstärke | Ampere (A)
Temperatur | Kelvin (K)
Stoffmenge | Mol (mol)
Lichtstärke | Candela (cd)
Kraft | Newton (N)
Energie, Arbeit | Joule (J)
Leistung | Watt (W)
Druck | Pascal (Pa)
Frequenz | Hertz (Hz)
elektrische Spannung | Volt (V)
elektrischer Widerstand | Ohm (Ω)
elektrischer Leitwert | Siemens (S)
elektrische Ladung | Coulomb (C)
Kapazität (Kondensator) | Farad (F)
Induktivität (Spule) | Henry (H)
magnetische Flussdichte | Tesla (T)
magnetischer Fluss | Weber (Wb)
Drehmoment | Newtonmeter (Nm)
Geschwindigkeit | Meter pro Sekunde (m/s)
Beschleunigung | Meter pro Quadratsekunde (m/s²)
Dichte | Kilogramm pro Kubikmeter (kg/m³)` },
  economy: { oneWay: true, text: `
Verkaufte Menge mal Verkaufspreis | Umsatz
Erlöse minus Kosten, wenn mehr übrig bleibt als ausgegeben wurde | Gewinn
Kosten, die unabhängig von der Menge anfallen, zum Beispiel Miete | Fixkosten
Kosten, die mit der Menge steigen, zum Beispiel Material | variable Kosten
Verkaufspreis minus variable Kosten je Stück | Deckungsbeitrag
Menge, ab der kein Verlust mehr entsteht | Gewinnschwelle, Break-even-Point
Allgemeiner Anstieg der Preise, das Geld verliert an Wert | Inflation
Allgemeiner Rückgang der Preise | Deflation
Wert aller Waren und Dienstleistungen, die in einem Land in einem Jahr für den Endverbrauch entstehen | Bruttoinlandsprodukt, BIP
Das Auf und Ab der gesamten Wirtschaft | Konjunktur
Phase, in der die Wirtschaftsleistung zurückgeht | Rezession
Finanzielle Hilfe des Staates für Unternehmen oder Haushalte | Subvention
Markt mit nur einem Anbieter | Monopol
Markt mit wenigen großen Anbietern | Oligopol
Markt mit vielen Anbietern und vielen Nachfragern | Polypol
Fähigkeit, Rechnungen pünktlich zu bezahlen | Liquidität
Gewinn im Verhältnis zum eingesetzten Kapital | Rentabilität
Abzug für schnelles Bezahlen | Skonto
Sofortiger Preisnachlass, zum Beispiel für große Mengen | Rabatt
Nachträglicher Preisnachlass am Ende eines Zeitraums | Bonus
Lohn vor Abzug von Steuern und Sozialabgaben | Bruttolohn
Lohn, der nach allen Abzügen ausgezahlt wird | Nettolohn
Vertrag zwischen Gewerkschaft und Arbeitgebern über Löhne und Arbeitsbedingungen | Tarifvertrag
Gewählte Vertretung der Beschäftigten in einem Betrieb | Betriebsrat
Geld, das den Eigentümern eines Unternehmens gehört | Eigenkapital
Geld, das ein Unternehmen anderen schuldet, zum Beispiel Kredite | Fremdkapital
Wertverlust von Maschinen und Fahrzeugen, der als Aufwand verbucht wird | Abschreibung
Gesetzliches Recht, wenn eine gekaufte Sache von Anfang an Mängel hat | Gewährleistung
Freiwilliges Versprechen des Herstellers oder Händlers | Garantie
Die Fähigkeit, selbst gültige Verträge zu schließen, voll ab 18 Jahren | Geschäftsfähigkeit` }
};

export interface ReadyCards extends Omit<Words, 'text'> {
  cards: CardText[];
}

export function readyDeck(id: string): ReadyCards | null {
  const deck = Object.hasOwn(DECKS, id) ? DECKS[id] : undefined;
  if (!deck) return null;
  const { text, ...rest } = deck;
  return {
    ...rest,
    cards: text.trim().split('\n').map((line) => {
      const [front = '', back = ''] = line.split(' | ');
      return { front, back };
    })
  };
}
