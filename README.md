<div align="center">

<a href="https://m7neeb.github.io/courseify/"><img src="docs/banner.png" alt="Courseify: your timetable, tests and homework in one place, with a plan for every evening and courses to learn from." width="100%" /></a>

<br />

**[Open Courseify](https://m7neeb.github.io/courseify/)** &nbsp;·&nbsp; [What it does](#what-it-does) &nbsp;·&nbsp; [Themes](#six-themes) &nbsp;·&nbsp; [Courses included](#courses-included) &nbsp;·&nbsp; [Your data](#your-data) &nbsp;·&nbsp; [Run it locally](#run-it-locally)

<br />

[![Deploy](https://github.com/M7neeb/courseify/actions/workflows/deploy.yml/badge.svg)](https://github.com/M7neeb/courseify/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

<br />

Courseify is a free study app for school. It takes your timetable, homework and tests from the apps
your school already uses, works out what to do on which evening, and has the courses, drills and
flashcards to do it with. It runs in the browser, installs on your phone and works without a
connection. You need no account.

<div align="center">
<img src="docs/screenshots/desktop-home.png" alt="The start page: today's lessons, the coming tests and what changed at school" width="900" />
</div>

## What it does

### Plans your school week

<img src="docs/screenshots/desktop-calendar.png" alt="The calendar with tests, homework and study time" width="49%" /> <img src="docs/screenshots/desktop-plan.png" alt="The study plan for a test on resistor networks" width="49%" />

- Connect WebUntis, IServ or Moodle once. Timetable, cancelled lessons, homework, tests, course
  rooms and dates then come in by themselves.
- See what changed since the last look: a cancelled lesson, a test that was moved, new material, a new
  mark. Hand-ins are listed with a link to the page.
- A calendar as month, week or list. Every day shows its lessons in the colours of their subjects, and
  a lesson opens with its room, what is due in it and your last notes.
- Every test gets a study plan. Say how hard each topic is and how well you know it, and the days up
  to the test are filled by that.
- Take a practice test on exactly those topics. It draws on your courses, the drills and your own
  cards, gives a mark, and the plan follows the result.
- Less time today? Say how much fits, and the plan moves the rest to later days.
- A study session walks you through the evening: one thing at a time, with a timer, breaks and the
  time you will be done.
- Homework is planned too, around school, the way home and your own dates.
- Missed a few days? Courseify lists the lessons you missed and turns them into tasks.
- Marks with averages, the mark you need next, and the subjects where one good test lifts your grade.
- Write things down the way they are said in class: *Maths p. 43 by Friday* becomes homework,
  *Dentist tomorrow 15:30* a date. The plus at the top of every page takes both.
- Notes from school, sorted by subject, with photos of the board, and notebooks for summaries with
  formulas, tables and terms that can quiz you.
- Reminders in the evening, before school and when it is time to study, also with the app closed. On
  an iPhone, add Courseify to the Home Screen first.

<img src="docs/screenshots/desktop-notes.png" alt="Notes from school as cards in the colour of their subject" width="49%" /> <img src="docs/screenshots/desktop-courses.png" alt="The course library, starting with the courses in progress" width="49%" />

### Teaches

<img src="docs/screenshots/desktop-lesson.png" alt="A lesson on Ohm's law" width="49%" /> <img src="docs/screenshots/desktop-drill.png" alt="A subnetting drill, half solved" width="49%" />

- Lessons come in three depths, with worked examples, diagrams, graphs you can drag, and videos that
  stop to ask you something. Switch between German and English in any lesson.
- Sixteen question types: from multiple choice to setting commas in a sentence, and Python, JavaScript,
  SQL and command-line tasks that are checked in the browser.
- Drills with endless new problems and a solution you open step by step: number systems, subnets,
  IPv6, electronics, physics, cost accounting and maths. Mixed sets ask a different kind each time.
- What could come up in a test, worked out from the course room, homework, notes and notebooks, with the reason for each topic. From the list comes a plan, or a course.
- Worksheets (PDF, Word, PowerPoint, OpenDocument, text) are read on the device for the topics of a test, and their text goes into a course made from it.
- After the last lesson of the day it asks what each subject was about. One line or one tap is enough, and the next test knows it.
- Listening comprehension: twelve English texts read aloud, with exam questions and the text afterwards.
- 18 ready-made decks of flashcards: exam English, false friends, technical English, rhetorical devices, IT
  abbreviations, units and business terms. One tap adds a deck, from then on it is yours to change.
- Worksheets from any of these drills to print, with squared space to work in and the solutions on their own page.
- German spelling with the rule for every sentence: commas, capital letters, *das* or *dass*. For English,
  the irregular verbs. For both, dictation: listen, write, and see which words were wrong.
- What you got wrong comes back at the right time. Skills go from *Attempted* to *Mastered* and fade
  when you stop practising.
- Your own flashcards, from a pasted list or an Anki or Quizlet export. *Learn* asks each word until
  you can write it in both directions, and a practice test on the deck ends with a mark.
- Cards from a photo: draw boxes over the labels of a circuit or a network plan, and each box is asked.
- Mock exams with a result for each unit, printable cheat sheets and a focus timer.

### Shows the way of a calculation

<img src="docs/screenshots/desktop-calc.png" alt="A curve sketched step by step: derivatives, zeros and turning points next to the graph" width="49%" /> <img src="docs/screenshots/desktop-learn.png" alt="Learning a deck of vocabulary: pick the German word for reliable" width="49%" />

- A pocket calculator that can be typed on, with fractions, brackets and a list of past sums.
- 31 tools that write down every step: quadratic equations, systems of equations, curves, integrals,
  triangles, statistics, subnets and VLSM, number systems, truth tables, resistor networks, cable
  sizes and more. One tap puts the way into a notebook.
- A formula collection by subject. Fill in what you know, and it solves for the rest.
- A function plotter that marks zeros, turning points and crossings.

### Answers questions

<div align="center">
<img src="docs/screenshots/desktop-chat.png" alt="A lesson on Ohm's law with the side chat next to it, explaining why a smaller resistance lets more current through" width="900" />
</div>

- The speech bubble at the top of every page opens a chat that knows which lesson, question or test
  is open. Leave the page out if the question is about something else.
- Without a key, one tap copies the question and opens your own Claude or ChatGPT.
- With an API key from Anthropic or OpenAI the answer appears next to the lesson, also for a photo of
  a worksheet. The key stays on your device. Both companies bill it by use, separately from a
  subscription.
- An unsolved exercise gets a hint first. In exams and tests the chat is off.

### Makes courses from your notes

*Create a course* asks what it should cover and writes a brief for an AI chatbot of your choice. Paste
the reply into *Import* and it is a course, one unit at a time. A list of terms is enough for
flashcards and questions, with no chatbot involved. Courses can be shared as a file or a link.

### Has games for the break

<img src="docs/screenshots/desktop-games.png" alt="The games: chess, a daily puzzle, Minesweeper, Sudoku, 2048 and more" width="49%" /> <img src="docs/screenshots/desktop-chess-review.png" alt="A chess game review" width="49%" />

- Chess against 29 bots from 100 to 3200 Elo, with a review of every game, puzzles and endgames.
- Minesweeper, Sudoku, 2048, a daily word and Blocky, a small 3D block world for computers.
- Study games that use the terms from your own courses, a weekly boss and a quiz duel for two.
- A reasoning test with a cautious result, plus typing, reaction and memory tests.

## Six themes

Calm greys, solid buttons and one colour each, in light and dark. Every theme has its own typeface.

<img src="docs/screenshots/themes.png" alt="The start page in all six themes: Board, Sea, Walnut, Marble, Clock and Rosewood" width="100%" />

## On your phone

<div align="center">
<table>
  <tr>
    <td><img src="docs/screenshots/phone-home.png" width="180" alt="Start page on a phone" /></td>
    <td><img src="docs/screenshots/phone-plan.png" width="180" alt="Study plan on a phone" /></td>
    <td><img src="docs/screenshots/phone-calendar.png" width="180" alt="Calendar on a phone" /></td>
    <td><img src="docs/screenshots/phone-lesson.png" width="180" alt="A graph in a lesson on a phone" /></td>
    <td><img src="docs/screenshots/phone-games.png" width="180" alt="Games on a phone" /></td>
  </tr>
</table>
</div>

In Safari, tap *Share*, then *Add to Home Screen*. In Chrome, open the menu and choose *Install app*.

## Courses included

They are in your library from the first start. When one gets a new version it updates and your
progress stays. Delete the ones you don't need; the course gallery brings them back.

| Course | Language | Lessons |
|---|---|---|
| Chess: from improver to 1000 | English | 17 |
| Mathe: Funktionen von der Geraden bis zur Exponentialfunktion | German and English | 19 |
| Physik: Bewegung, Kraft, Energie und Wärme | German and English | 22 |
| Deutsch: Rechtschreibung, Erörterung und Textanalyse | German | 22 |
| Englisch: Grammatik und Texte fürs Fachabitur | German | 20 |
| Netzwerke: vom Kabel bis zum Subnetz | German and English | 15 |
| IT-Systeme: EVA-Modell, Einheiten und Zahlensysteme | German and English | 19 |
| Hardware und Datendarstellung: Geräte, Zweierkomplement und ASCII | German and English | 27 |
| Softwareentwicklung: Phasen, Vorgehensmodelle und GUI-Gestaltung | German and English | 24 |
| Elektrotechnik: Leistung, Effektivwert und Leitungsdimensionierung | German and English | 24 |
| Elektrotechnik: Gesamtwiederholung mit Probetest | German and English | 15 |
| Hardware und Datendarstellung: Übungsaufgaben mit Lösungsweg | German and English | 4 |
| Softwareentwicklung kompakt: Regeln und Vorgehensmodelle anwenden | German and English | 4 |
| Datenbanken: ER-Modell, Schlüssel und Tabellen | German and English | 20 |
| Elektrotechnik: Strom, Leistung und Wechselspannung | German and English | 23 |
| Elektrotechnik kompakt: SI-Präfixe, Arbeitsstättenverordnung und Sinus | German and English | 11 |
| Das Pflichtenheft verstehen | German and English | 11 |
| SQL-Detektiv: Der Fall des Blauen Kristalls | German and English | 7 |
| Programmieren: Pseudocode und Python | German and English | 8 |
| Linux: Die Kommandozeile von Grund auf | German and English | 7 |
| IT-Sicherheit: Schutzziele, Phishing und Passwörter | German and English | 7 |
| Wirtschaft und Rechnen: Prozent, Netzplan, Kosten und Ausbildungsrecht | German and English | 8 |

Wrote a good one? [Suggest it for the gallery](https://github.com/M7neeb/courseify/issues/new?template=course.yml).

## Your data

Courses, marks, notes and progress are stored in your browser. There are no analytics and no ads.
Some parts need the internet, and only if you use them:

| Part | What leaves your device |
|---|---|
| Sync | Your data goes to a hidden folder in your own Google Drive. |
| School apps | Your login goes to your school's server. For WebUntis and IServ it passes through a relay that stores nothing, because browsers may not ask those servers directly. |
| Reminders | A server stores the address of your browser's push service and the times to wake it. The text is written on your device. |
| Side chat | With a key: your question, a photo you add and the page you send along go straight to Anthropic or OpenAI. |
| Leaderboard | The name you pick and your scores. |

The [privacy page](https://m7neeb.github.io/courseify/privacy.html) has the details. *Settings* has a
backup of everything in one file, and a mode for shared computers.

## Run it locally

Requires Node 22 or newer.

```bash
git clone https://github.com/M7neeb/courseify.git
cd courseify
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm test` | Unit tests for the app logic and the servers |
| `npm run check` | Type checks (svelte-check) |
| `npm run build` | Production build into `dist/` |
| `npm run e2e` | End-to-end tests in Chromium and WebKit (iPhone 15) |
| `npm run screenshots` | Takes the pictures on this page again (build first) |

The end-to-end tests and the screenshots need the browsers once: `npx playwright install chromium webkit`.
Every push to `main` is tested, built and published to GitHub Pages.

```
src/
  core/        app logic without any interface: planning, mastery, review, drills, chess, storage
  features/    one folder per screen
  blocks/      one renderer per lesson block type
  ui/          shared components
  push/        the part that runs when a reminder wakes the phone
  styles/      the look; themes.css holds what the six themes share
  i18n/        English and German interface text
courses/       the courses that come with the app
server/        three small optional servers: school relay, reminders, leaderboard
scripts/       puzzle banks, screenshots, server deploys
tests/e2e/     end-to-end tests
```

## Course format

A course is one JSON file: **course → units → lessons → blocks**.

```json
{
  "schemaVersion": 2,
  "id": "linear-functions",
  "title": "Linear Functions",
  "subject": "Math",
  "language": "en",
  "modules": [
    {
      "id": "m1",
      "title": "What is a function?",
      "lessons": [{ "id": "m1-l1", "title": "Inputs and outputs", "blocks": [] }],
      "test": { "id": "m1-test", "type": "module-test", "questions": [] }
    }
  ]
}
```

- **Blocks:** `text` (three depths), `callout`, `example`, `image`, `video`, `flashcards`, `quiz`,
  `code` (runnable), `drill` (generated practice), `graph` (with sliders), `chess`, plus `module-test`
  and `final-exam`.
- **Questions:** multiple choice, true/false, short answer, fill in the blank, numbers, several
  correct, matching, ordering, written, hotspot (tap the picture), code and chess puzzles.
- **Formulas** in LaTeX (`$...$`), **diagrams** as Mermaid code blocks, and an optional **glossary**.
- **Bilingual content** lives in `i18n: { "de": {…}, "en": {…} }` on any block or question.
- **Ids are stable.** Progress and mastery are stored against them, so importing an improved version
  of a course keeps your history.

The full reference is in [`src/prompts/schema.md`](src/prompts/schema.md).

## Built with

- [Svelte 5](https://svelte.dev), TypeScript and [Vite](https://vite.dev), with [vite-plugin-pwa](https://vite-pwa-org.netlify.app) for offline use
- [idb](https://github.com/jakearchibald/idb) for storage, [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) for spaced review
- [marked](https://marked.js.org), [DOMPurify](https://github.com/cure53/DOMPurify), [KaTeX](https://katex.org) and [Mermaid](https://mermaid.js.org) for lessons
- [Pyodide](https://pyodide.org) for Python and [sql.js](https://sql.js.org) for SQL, [PDF.js](https://mozilla.github.io/pdf.js/) for worksheets, all downloaded on first use
- [chess.js](https://github.com/jhlywa/chess.js) and [Stockfish 18](https://stockfishchess.org) (the lite build from [stockfish.js](https://github.com/nmrugg/stockfish.js)), puzzles from the [Lichess database](https://database.lichess.org/#puzzles) (CC0), pieces from [Noto Sans Symbols 2](https://github.com/notofonts/symbols)
- [three.js](https://threejs.org) for Blocky, [Playwright](https://playwright.dev) for the end-to-end tests
- Typefaces under the SIL Open Font License: Hanken Grotesk, Source Sans 3, Source Serif 4, Archivo, Atkinson Hyperlegible, Barlow, Lexend and JetBrains Mono

## License

[MIT](LICENSE). The bundled Stockfish engine is GPL v3, see
[`STOCKFISH-LICENSE.txt`](public/engine/STOCKFISH-LICENSE.txt).
