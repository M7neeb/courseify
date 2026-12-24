// The single source of truth for the app version and the "What's new" list.
// Bump VERSION and add one CHANGELOG entry at the top when you ship user-visible changes.

export const VERSION = '1.108.0';

export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

/** Newest first. */
export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.108.0',
    date: '2026-12-24',
    changes: [
      'My cards has a new look: every deck with its picture, the colour of its subject and a bar that shows how much is firm, being learned and new.',
      'The page of a deck starts with the ways to learn and its cards. New cards are added in one place: one, many at once, or from a picture.'
    ]
  },
  {
    version: '1.107.0',
    date: '2026-12-24',
    changes: [
      'New: dictation. The app reads a sentence aloud, at normal speed or slowly, you write it, and wrong words are marked. German and English in three levels, in the drills.',
      'Your own decks can be dictated too. The meaning is shown after each word, and missed ones come again until all are right.'
    ]
  },
  {
    version: '1.106.0',
    date: '2026-12-24',
    changes: [
      'New for your own cards: a picture with covered spots. Take a photo of a circuit, a network plan or the board, draw boxes over the labels, and every box becomes a card that asks what is under it.',
      'Any card can have a picture on its front or back. On a computer you can paste one.',
      'A photo in a notebook, a note or a task can be made into cards: open it and tap "Make cards of it".',
      'The backup file now has your photos in it. Before, they were missing.'
    ]
  },
  {
    version: '1.105.0',
    date: '2026-12-24',
    changes: [
      'The page of a subject leads to its drills: commas for German, verbs for English, equations for maths.',
      'A test on commas, spelling or irregular verbs shows the drill that helps.'
    ]
  },
  {
    version: '1.104.0',
    date: '2026-12-24',
    changes: [
      'New in the drills: 79 irregular English verbs in three levels. Type both forms, Enter leads on, and a miss comes back a few verbs later.',
      'The link to the plan of a test is easier to read on its coloured line.'
    ]
  },
  {
    version: '1.103.0',
    date: '2026-12-24',
    changes: [
      'New in the drills: German. Set the commas, tap the words that need a capital letter, and choose between das and dass, seit and seid and other pairs.',
      'Every sentence shows its rule. A sentence you got wrong comes back a few tasks later.'
    ]
  },
  {
    version: '1.102.0',
    date: '2026-12-24',
    changes: [
      'Every common subject has a colour of its own that stays: maths blue, German red, English yellow. Before, a new subject could change the others.',
      'You can choose the colour of a subject on its page. It then has it on Home, in the calendar, the timetable and the library.',
      'Long school names such as Deutsch/Kommunikation find their course and their colour.',
      'In a study session, a vocabulary test leads straight to learning its words.'
    ]
  },
  {
    version: '1.101.0',
    date: '2026-12-24',
    changes: [
      'New course: German for the exam. Commas, das and dass, indirect speech, analysing a text, writing an argument, poems, plays and the epochs, in 22 lessons.',
      'New kind of question: set the missing commas by tapping the words. It says how many are still missing or too many. Your own courses can use it too.',
      'After a right answer the button at the bottom leads on to the next question. Before, it still said Check and counted another try.'
    ]
  },
  {
    version: '1.100.0',
    date: '2026-12-24',
    changes: [
      'Fifteen new tools with every step of the way. Maths: integrals and areas, tangents, triangles, vectors, growth, mean and spread, the binomial distribution.',
      'For IT: floating point numbers, IPv6 addresses, the size of a picture, RAID and file rights. For electronics: cable size, the resistor for an LED and the cost of electricity.',
      'The tools can be searched and sorted by subject.',
      'A corrected question says saved only once it is stored. Before, a quick reload could bring its report back.'
    ]
  },
  {
    version: '1.99.0',
    date: '2026-12-24',
    changes: [
      'New course: English, grammar and the texts of the exam (summary, comment, charts, formal e-mails), explained in German.',
      'Answers to choose from stand in a new order each time. In many ready-made courses the right one used to be first.',
      'The plan of a vocabulary test takes your list of words and leads straight to learning them.',
      'Answers with the curly apostrophe of a phone count as right.',
      'On a device set to German the app starts in German.'
    ]
  },
  {
    version: '1.98.0',
    date: '2026-12-24',
    changes: [
      'New for your own cards: learn until it sticks. Pick the answer, write it, then the other way round, until every word is right.',
      'New: a practice test on a deck, all words on one page, with points and a mark. The wrong ones can be learned straight away.',
      'Wrong letters are marked in the right answer, and hard to reach letters have their own keys.',
      'Your profile shows the year in squares and your milestones; time with the timer counts too.',
      'A deck can be read aloud in the language you choose. Copied language cards no longer lose their voice after a sync.'
    ]
  },
  {
    version: '1.97.0',
    date: '2026-12-24',
    changes: [
      'New: a calculator, with fractions, angles, powers and the sums you did before.',
      'New: 16 tools that show every step. Quadratic equations, systems of equations, curve sketching, fractions, number systems, subnets, truth tables, resistor networks and more.',
      'The function plotter finds zeros, high and low points and crossings by itself.',
      'A worked solution can go into your notebook, and the search finds every tool and formula.'
    ]
  },
  {
    version: '1.96.0',
    date: '2026-12-23',
    changes: [
      'Every course has a picture. The library is a shelf now, and shows one subject at a time if you like.',
      'A subject starts with its picture, its course and the ways to study it. The newest marks come first.',
      'A course has the colour of its subject everywhere, and no two course subjects share one.',
      'The course gallery is much shorter on a phone.'
    ]
  },
  {
    version: '1.95.0',
    date: '2026-12-23',
    changes: [
      'New course: Maths, functions from straight lines to exponentials, with graphs you can move and a whole exam question.',
      'New course: Networks, from the cable to the subnet, with many worked addresses.',
      'A locked unit can be opened anyway, for when the test comes before you got that far.',
      'Lessons start sooner on a phone: all tools are in one row. Tables fit the screen and are easier to read.'
    ]
  },
  {
    version: '1.94.0',
    date: '2026-12-23',
    changes: [
      'New: Notebooks, one for each subject. Write pages with headings, lists, terms, key points, formulas, tables and photos; they look finished while you write and save by themselves.',
      'Quiz me covers the terms and formulas of a page, and its terms become flashcards with one tap.',
      'Start a summary from a test: its topics and the key points of the course are filled in already.',
      'Two devices can write on the same page: both keep their lines.'
    ]
  },
  {
    version: '1.93.0',
    date: '2026-12-23',
    changes: [
      'New: Formulas. More than 100 for electronics, maths, IT, physics and business: type what is given in any unit, and it rearranges the formula, works it out and shows every step.',
      'A test plan and the Formulas page list the formulas that test needs. Star the ones you use, print a subject, or learn them as cards.'
    ]
  },
  {
    version: '1.92.0',
    date: '2026-12-23',
    changes: [
      'Cheat sheets: fixed a mistake that pinned them to the bottom of the screen and cut their text off.',
      'Practice: when only your own cards are due, they come first with a button to start.',
      'My cards: the numbers next to the decks now add up to what is planned for today.',
      'Creating a course: the starting points are one line each on a phone.'
    ]
  },
  {
    version: '1.91.0',
    date: '2026-12-23',
    changes: [
      'Home: during a lesson and in the break after it, one tap opens it to write down homework or a note.',
      'Every lesson on Home opens like in the calendar, and takes notes with photos as well as homework.',
      'Units: flashcards, cheat sheet, challenge and mock exam are short rows at the end of the page.',
      'Lessons: the button that leads on is large and comes first on a phone.'
    ]
  },
  {
    version: '1.90.0',
    date: '2026-12-23',
    changes: [
      'Courses: ready-made courses that are in your library already are no longer listed a second time below it.',
      'Progress: subjects show the courses you have begun, and milestones show what you reached last and what is closest.',
      'Drills: each topic shows its first drills, the rest opens with one tap.',
      'The menu of a course far down opens upwards on a phone, so that its last entries can be reached.',
      'The line at the top of a unit fits on a phone again.'
    ]
  },
  {
    version: '1.89.0',
    date: '2026-12-23',
    changes: [
      'Home: homework for a lesson today is asked for before that lesson and no longer planned for the evening after it.',
      'Home: in the evening the subjects of the next school day are listed, to pack your bag by.',
      'Home: a trip runs through the week as one bar, and a cancelled lesson or an earlier end is written on its day.',
      'Grades: with more than three subjects each is one line with its latest marks. A tap opens the rest.',
      'Grades: the subjects where one good mark is enough for the better grade on the report.'
    ]
  },
  {
    version: '1.88.0',
    date: '2026-12-23',
    changes: [
      'Homework: narrow the list down to one subject, tasks take one line each, and what is more than two weeks away is folded up.',
      'School apps: mails are gathered under one line, so that a cancelled lesson is not buried under newsletters.',
      'Course rooms open by topic instead of showing every file at once.',
      'The search finds files from your course rooms, letters from school, and your teachers.',
      'Hand-ins that no longer matter can be put aside all at once.',
      'The calendar no longer lists homework twice that is already in the plan for today.'
    ]
  },
  {
    version: '1.87.0',
    date: '2026-12-23',
    changes: [
      'Calendar: holidays and trips run through the month as one bar, every day shows its lessons in their colours, and a cancelled lesson or a later start is written on the day.',
      'Calendar: a list of the coming weeks next to month and week. A tap on a date opens the whole day.',
      'Calendar: show or hide school, tests, homework, dates and studying. On a phone a swipe turns the page.',
      'The week is readable down to the last block, and each one opens: a lesson with its room, what is due in it, your last notes and a button for new homework.',
      'School apps: a list of everything that changed since the last look, such as a cancelled lesson, a test that was moved, new material or a new mark.',
      'School apps: what is still to be handed in and what was missed, with a link to the page.',
      'What you type right after saving a note, homework, a mark or a card is no longer wiped.',
      'The school days left until the next holidays.'
    ]
  },
  {
    version: '1.86.0',
    date: '2026-12-23',
    changes: [
      'The mock exam shows how each unit went, the weakest first, with links to the lessons to go over.',
      'Home is much shorter on a phone: each course shows the unit you are in, and the rest opens with "See all".',
      'The mock exam always has a length ticked, and a small course can be asked in full.',
      'Course titles no longer fly across the bottom bar when a page changes.',
      'Milestones are named under the date on Home and no longer cover your tests.'
    ]
  },
  {
    version: '1.85.0',
    date: '2026-12-23',
    changes: [
      '"Less time today?" on Home: say how much studying fits into this one day, and the plan moves the rest to the days that are left.',
      'Dates in the calendar are written on two lines on a phone instead of being cut off in the middle.',
      'Course cards on a phone use their whole width.',
      'A practice test on a topic that only the drills know has eight problems instead of one, quadratic equations included.',
      'A long course title no longer pushes the flashcards and the cheat sheet off the side of a phone.',
      'After an update the app has less to download.'
    ]
  },
  {
    version: '1.84.0',
    date: '2026-12-23',
    changes: [
      'Drills are sorted by topic, with a search. On top are the ones for your next test and those you practised last.',
      'Mixed sets: ten problems from one topic, a different kind each time, the way a test asks.',
      'The last tab is called Practice and leads on when nothing is due: skills that are not solid yet, your cards, the drills and the timer.',
      'The focus timer and Progress show your study time day by day, in the colours of your subjects.',
      'Progress starts with the subjects you have begun.'
    ]
  },
  {
    version: '1.83.0',
    date: '2026-12-23',
    changes: [
      'A plus at the top of every page. Write "Maths p. 43 by Friday" or "Dentist tomorrow 15:30" and it becomes homework, a test, a date or a note, with the subject and the day filled in. On a computer, press N.',
      'During a lesson the plus already knows the subject, and homework without a day goes to the next lesson.',
      'Photos in notes and homework: take a picture of the board. With Google Drive connected they show up on your other devices too.',
      'The page with your notes shows the notes first. The form for a new one opens when you tap it.'
    ]
  },
  {
    version: '1.82.1',
    date: '2026-12-23',
    changes: ['The Games pages carry the same logo as the rest of the app.']
  },
  {
    version: '1.82.0',
    date: '2026-12-22',
    changes: [
      'New themes, all built like the chess one: calm greys, solid buttons and a single colour. Sea, Walnut, Marble, Clock and Rosewood replace the seven old ones; Board stays as it was.',
      'Small grey text is darker by day and brighter at night in every new theme.',
      'If you used one of the old themes, the app moved you to the closest new one. You can pick another in Settings.'
    ]
  },
  {
    version: '1.81.0',
    date: '2026-12-22',
    changes: [
      'A side chat: tap the speech bubble at the top of any page and ask. The lesson, question or test that is open goes along, unless you leave it out.',
      'Without a key it copies your question and opens your own Claude or ChatGPT. With a key from Claude or OpenAI the answer appears right in the app, also for a photo of a worksheet.',
      'Every question in an exercise has "Ask about this question". While it is unsolved you get a hint first.',
      'The chat is off while you write an exam, a practice test or one of the tests.',
      'Password fields for the school apps look like the other fields.'
    ]
  },
  {
    version: '1.80.0',
    date: '2026-12-22',
    changes: [
      'The month in the calendar says what a day holds: tests, homework and dates as labels in the colour of their subject, instead of dots and a key.',
      'Home shows the tests with the days that are left right under the week, and today\'s list is shorter.',
      'Notes from school are cards in the colour of their subject. The lesson that is on is filled in already, and you can search them and pick a subject.',
      'Homework is sorted next to its day, and every test shows how ready you are.',
      'Your courses start with the ones you are working on, and a tap anywhere on a course opens it.',
      'A unit marks where to go on, and says once why it is locked.',
      'Lessons use the whole width of a phone.'
    ]
  },
  {
    version: '1.79.0',
    date: '2026-12-22',
    changes: [
      'Language courses can bring recorded voices. Tapped words, conversations, listening questions and answers then sound like a person instead of the device, also offline.',
      'In a conversation every person has their own voice, and slow playback keeps the voice natural.',
      'Sharing a course as a file sends its recordings along.'
    ]
  },
  {
    version: '1.78.0',
    date: '2026-12-22',
    changes: [
      'Practice tests for every test at school: questions on exactly its topics, from your courses, the drills and your own cards, against the clock and with a mark at the end.',
      'The result changes the study plan. What went badly comes up more often, and you see what to go over.',
      'Study session: one tap on Home, and everything for today comes one after the other, the hardest first, with a timer, breaks and the time you will be done.',
      'Today\'s study steps link to the lessons, drills and cards on their topic.',
      'Formulas are set properly in hints, answers and the list of mistakes, and German answers are written with a comma.',
      'Chess and the games load when you open them, so the app itself starts faster.',
      'An exam with sounds on no longer gives away whether an answer was right.'
    ]
  },
  {
    version: '1.77.0',
    date: '2026-12-22',
    changes: [
      'Games are a shelf of tiles now: a picture for each, and a tap anywhere on it starts the game.',
      'The names in the bar at the bottom are no longer cut off on smaller phones.'
    ]
  },
  {
    version: '1.76.0',
    date: '2026-12-22',
    changes: [
      'All eight themes are reworked. Each one now sets the day in its own way: squared paper, a front page, one huge number, time plates on a quay, a measured drawing, chalk outlines, a slice of lemon, a square on the board.',
      'Home starts with the date and what the day holds. The bars with greeting and profile are gone.',
      'Checkboxes, choices, arrows and row buttons are drawn to match the theme on every screen.',
      'Progress and Profile are lists instead of boxes, units show each lesson once, and your courses take one row each.',
      'Fixed: answers in quizzes had almost invisible outlines in dark themes, and the weekly report on Progress was laid out wrong.'
    ]
  },
  {
    version: '1.75.0',
    date: '2026-12-22',
    changes: [
      'Study sessions start with a timer right from the plan. At the end you say how it went, and the plan follows. With reminders on, your phone tells you when the time is up, locked or not.',
      'Catch up: lessons you missed while you were away are planned as homework with one tap, before the next lesson in that subject.',
      'On Sunday evening the reminder sums up the week ahead: which tests, and how much studying.',
      'Settings on a phone are a short list now, one part at a time.',
      'Fixed: the part for sharing a course in its settings has its own heading again.'
    ]
  },
  {
    version: '1.74.0',
    date: '2026-12-22',
    changes: [
      'Language courses speak: tap a foreign word or sentence to hear it, tap again to hear it slowly. Flashcards, answers and your own copied cards have a speaker too.',
      'Conversations to listen to: by ear first, then with text and translation, then you take one of the parts.',
      'Listening questions: a sentence is played instead of shown.',
      'Fixed: explanations, hints and answers showed ** around words that should be bold.',
      'Read aloud picks a natural voice instead of the first one in the list.',
      'Tables on a phone keep words whole and scroll sideways when they are wide.'
    ]
  },
  {
    version: '1.73.0',
    date: '2026-12-22',
    changes: [
      'Home starts with your day: lessons, homework and studying at their times, ticked off right there. A school day that is over folds up, and all your courses are one tap away.',
      'The bar at the bottom of the phone has Today, Calendar, Homework, Courses, Games and Review. The menus are sorted the same way.',
      'Lessons with long code, formulas or long words no longer slide sideways on a phone.'
    ]
  },
  {
    version: '1.72.0',
    date: '2026-12-22',
    changes: [
      'Reminders on your phone, also when the app is closed: tomorrow in the evening, changes to your timetable before school, and when it is time to study. Turn them on in Settings.',
      'Every test gets a study plan now, also without a course. Say how hard each topic is and how well you know it, tick a session off with how it went, and the plan follows.',
      'Homework is planned by how much work it is, moves to an earlier evening when the last one is full, and is planned in the holidays as well.'
    ]
  },
  {
    version: '1.71.3',
    date: '2026-12-22',
    changes: [
      'School apps: holidays and exercises that two of your school\'s apps know show up only once.'
    ]
  },
  {
    version: '1.71.2',
    date: '2026-12-22',
    changes: [
      'School apps: IServ\'s exam plan and its other calendars are asked in more ways. Course marks from Moodle are looked for in the overview as well.'
    ]
  },
  {
    version: '1.71.1',
    date: '2026-12-22',
    changes: [
      'School apps: tests from Untis are looked for in more ways, also in the timetable itself. IServ calendars are read one by one where the school has no common one. Only this and next year\'s holidays come in. Moodle assignments show whether you handed them in and the mark you got.'
    ]
  },
  {
    version: '1.71.0',
    date: '2026-12-22',
    changes: [
      'Home tells you what is different at school in the coming week: later starts, earlier ends, cancelled and changed lessons.',
      'Fixed: an app you disconnect on one device now always goes on your others too.',
      'Tests: from the days left on Home it is two taps to a study plan. Courses of yours that fit are suggested, or you create a new one with topic, day, your teacher\'s notes and the course room filled in.'
    ]
  },
  {
    version: '1.70.0',
    date: '2026-12-22',
    changes: [
      'School: everything your school apps have now comes in. Untis: eight weeks of lessons with teachers, holidays, news, messages and absences. Moodle: course rooms with files and links, assignments, marks and announcements. IServ: all calendars, exercises with what there is to do, notices and mail.',
      'Home: a new school board. What is on right now and what comes next, your day as a line, days left until each test, homework and the latest from school.',
      'Each subject has its own colour, the same one on Home, in the timetable, in the calendar and on its page.',
      'Timetable and week view: your week in blocks, as long as the lessons are, with what is cancelled or changed.',
      'School apps: shows what came in from each app and what your school doesn\'t offer. Something missing? Copy a report without anything personal in it.'
    ]
  },
  {
    version: '1.69.0',
    date: '2026-12-22',
    changes: [
      'Focus timer: pick the subject you study for, or start it from a subject\'s page. You see your minutes for each subject.',
      'Search: finds your subjects, homework, tests, notes from school and dates, also when a subject is written another way.',
      'Fixed: study time from two devices on the same day now adds up.'
    ]
  },
  {
    version: '1.68.0',
    date: '2026-12-22',
    changes: [
      'Sync: on a school or shared computer, choose "Connect on a school or shared computer". Everything then stays in the open tab only, goes to your Google Drive by itself, and nothing of yours is left when you finish, close the tab or walk away.',
      'Settings: delete everything Courseify keeps on a device, also after you used it on a computer that isn\'t yours.',
      'School apps: connect once and use it on all your devices. The sign-in goes to your Google Drive locked with a code that only you see. Lessons and dates from school sync too.',
      'Leaderboard: with Google Drive connected you are the same player on every device, with one name and one number. Accounts made twice by mistake are joined into one with all their results.'
    ]
  },
  {
    version: '1.67.3',
    date: '2026-12-22',
    changes: [
      'School apps: Untis is offered again even when one connection to it fails.'
    ]
  },
  {
    version: '1.67.2',
    date: '2026-12-22',
    changes: [
      'Untis can be connected now: menu, School apps, find your school by name and sign in.'
    ]
  },
  {
    version: '1.67.1',
    date: '2026-12-22',
    changes: [
      'School apps: says so when Untis can\'t be reached, instead of letting you try to sign in.'
    ]
  },
  {
    version: '1.67.0',
    date: '2026-12-22',
    changes: [
      'New: Subjects. Every subject has its own page with marks, tests, homework, the next lesson, notes and the course to learn with. The list makes itself from your timetable, homework, tests and marks, and knows that M, Mathe and Mathematik are the same.',
      'Grades: a test you wrote asks for its mark once it is over, and saves it with subject and date. Charts show your marks and your average over time, per subject and overall, with what every mark did to it and the mark for your report. Oral marks can count for a share of their own.',
      'Notes from school: write down what a teacher said. If it speaks of a test, the note shows in the plan for that test and in the calendar.',
      'Marks that your school enters in Untis come in by themselves, where the school shows them.'
    ]
  },
  {
    version: '1.66.0',
    date: '2026-12-22',
    changes: [
      'New: School apps. Connect Moodle, Untis, IServ or a calendar link once, and your timetable, homework, tests and dates come in by themselves. What is cancelled shows as cancelled, and what the school moves is moved here too.',
      'The calendar plans your day by the clock: school, when you are home, homework, what to learn for which test and how many lessons, then free time. Set your way home and when you want to start under "How long do you want to study?".',
      'A test from school finds the course that fits its subject.',
      'The file for your phone\'s calendar now has two weeks of learning at its times, with reminders.'
    ]
  },
  {
    version: '1.65.0',
    date: '2026-12-22',
    changes: [
      'New looks for seven of the eight themes: Notebook, Paper, Ink, Harbour, Blueprint, Chalk and Citrus each have their own typeface, colours and shapes, by day and by night. Board stays as it was.',
      'Themes: the course menu, the tab bar on phones, the Tests area and the calendar now follow the theme you picked.',
      'Lessons: leaving right after "Mark done and continue" no longer pulls you into the next lesson.'
    ]
  },
  {
    version: '1.64.0',
    date: '2026-12-22',
    changes: [
      'New: a calendar with your own dates, tests, homework and school lessons, by month or by week. Dates can repeat, last several days, and mark days without studying.',
      'The calendar plans your learning: for every test with a course it shows, day by day, which lessons to do and about how long they take. Several tests share the days, and you can say how long you want to study on each weekday.',
      'Home now starts with the coming seven days.'
    ]
  },
  {
    version: '1.63.0',
    date: '2026-12-22',
    changes: [
      'IQ test: more exact, with 15 puzzles in each part and four memory tasks. It takes about an hour now, with a break after every part.',
      'Tests: once you have finished the IQ test and one more test, you also get one score from all of them together. Puzzles you had seen before don\'t count twice.',
      'Tests: ranges now also allow for a kind of puzzle that suits you better than the others, and memory scores use published results. Your earlier results are worked out again and can move by a few points.'
    ]
  },
  {
    version: '1.62.0',
    date: '2026-12-22',
    changes: [
      'A plan for your next test: add the test under Homework, pick the course and its units, and Courseify spreads the lessons, practice and mock exams over the days that are left.',
      'Home shows what to do today for each test, and ticks it off as you learn.',
      'Mock exams from a plan ask only about the units of the test, and their results are kept there.',
      'Fixed: a message that followed right after another one could not be tapped.'
    ]
  },
  {
    version: '1.61.0',
    date: '2026-12-22',
    changes: [
      'The IQ tests now adjust to you: harder puzzles after a right answer, easier ones after a wrong one',
      'Two new kinds of puzzle (moving shapes and number grids), folded paper and line overlays in the full IQ test, and 315 new puzzles',
      'IQ results score each part as its own skill, name what stands out, and give a more honest range. Older results are worked out again the same way'
    ]
  },
  {
    version: '1.60.0',
    date: '2026-12-22',
    changes: [
      'Six new business drills: purchase price, VAT, selling price, break-even point, interest and depreciation. Endless problems on three levels, each with the solution step by step.'
    ]
  },
  {
    version: '1.59.1',
    date: '2026-12-22',
    changes: [
      'How sure are you: the question is easier to read before you pick an answer.',
      'Screen readers read the Sudoku and Minesweeper boards correctly.'
    ]
  },
  {
    version: '1.59.0',
    date: '2026-12-22',
    changes: [
      'Timetable: enter your first day back after the holidays. Home and the due day of homework then wait until school starts again.'
    ]
  },
  {
    version: '1.58.1',
    date: '2026-12-22',
    changes: [
      'The menu is sorted into My stuff, School and Practice, and the profile menu and the Explore menu now scroll to their last entry.'
    ]
  },
  {
    version: '1.58.0',
    date: '2026-12-22',
    changes: [
      'New page, Timetable: enter your school week. Homework is then due in the next lesson of its subject, and Home shows what comes next.'
    ]
  },
  {
    version: '1.57.0',
    date: '2026-12-22',
    changes: [
      'Homework: put homework and tests in your phone\'s calendar, with a reminder the day before.',
      'Fixed: the study reminder for the calendar ended before it started when set late in the evening, and could begin on a rest day.',
      'Fixed: when the browser blocks storage, tests did not start and My cards kept loading.'
    ]
  },
  {
    version: '1.56.0',
    date: '2026-12-22',
    changes: [
      'New test, How sure are you?: answer 30 two-way questions, say how sure you are each time, and see whether your feeling of knowing something can be trusted.'
    ]
  },
  {
    version: '1.55.0',
    date: '2026-12-22',
    changes: [
      'New page, Homework: write down homework and tests with the day they are due. What is due soon shows on Home, and a finished test leads to its mark in Grades.'
    ]
  },
  {
    version: '1.54.1',
    date: '2026-12-22',
    changes: [
      'Fixed: archived courses still showed up in your mistakes, the badge at the bottom and the study games.'
    ]
  },
  {
    version: '1.54.0',
    date: '2026-12-22',
    changes: [
      'My cards: type the answer and see whether it was right, almost right or different. You can also be asked from the back of the card.'
    ]
  },
  {
    version: '1.53.0',
    date: '2026-12-22',
    changes: [
      'New drills under Head training: Remember the square trains your working memory (1, 2 or 3 steps back), Mental arithmetic gives you one minute for as many sums as you can.'
    ]
  },
  {
    version: '1.52.0',
    date: '2026-12-22',
    changes: [
      'New page, Grades: enter your marks from school, see the average of each subject, and find out what you need in the next test.'
    ]
  },
  {
    version: '1.51.0',
    date: '2026-12-22',
    changes: [
      'Review shows how many cards come up on each of the next 7 days.',
      'Fixed: the Review page counted questions from archived courses, Home did not.'
    ]
  },
  {
    version: '1.50.0',
    date: '2026-12-22',
    changes: [
      'The search finds everything now: pages, drills, games, tests, your notes and your own cards, next to courses and lessons.',
      'Home says how many of your own cards are waiting today.',
      'Fixed: a second search right after pressing Enter showed no results.'
    ]
  },
  {
    version: '1.49.0',
    date: '2026-12-22',
    changes: [
      'New drill, Resistor colours: read the bands of a resistor, or pick the bands for a value. Look up tells you the value of a real one.',
      'Backups now hold your drill records and milestones too.'
    ]
  },
  {
    version: '1.48.0',
    date: '2026-12-22',
    changes: [
      'New test, Typing speed: copy eight sentences and see your words a minute, compared with 168,000 people on a keyboard or 37,370 on a phone.',
      'New test, Reaction time: tap when a dot shows, then tap the side it shows on. The result is the middle of your times.'
    ]
  },
  {
    version: '1.47.0',
    date: '2026-12-22',
    changes: [
      'My cards: write your own flashcards, one by one or as a pasted list, sort them into decks and study them. Each card comes back shortly before you would forget it, with at most 20 new cards a day.',
      'Under every lesson you can write a flashcard, and the flashcards of a course can be added to your own with one tap.'
    ]
  },
  {
    version: '1.46.1',
    date: '2026-12-22',
    changes: ['Fixed: your results from the Tests page were left out when a backup was restored, and did not reach your other devices through sync.']
  },
  {
    version: '1.46.0',
    date: '2026-12-22',
    changes: [
      'Ten new drills for electrical engineering: unit prefixes, resistors in series and in parallel, power, energy and cost, efficiency, wire resistance, voltage drop, load current and breaker, alternating voltage. New numbers every time, with a worked solution. Courses made with the prompt can use them too.',
      'In German, drills now write 2,5 instead of 2.5.'
    ]
  },
  {
    version: '1.45.0',
    date: '2026-12-22',
    changes: [
      'New test, Career interests: rate 48 activities and see which of six areas of work you like most, with example jobs. It saves every answer and shows the numbers from the time before.',
      'Personality test: each trait now also says how you compare with about 600,000 people who took the same test online.'
    ]
  },
  {
    version: '1.44.0',
    date: '2026-12-22',
    changes: [
      'My notes: a page with everything you wrote under your lessons, in all courses. Search it, open the lesson, copy it or save it as a file. The new Save lesson button puts a lesson on the same page.',
      'Focus timer: study for 15 to 60 minutes, then take a break. It keeps going while the app is closed, shows in the header, and adds the minutes to your week.',
      'Sync: a note you deleted or a lesson you marked as not done no longer comes back from your other device.'
    ]
  },
  {
    version: '1.43.0',
    date: '2026-12-22',
    changes: [
      'Personality test: 50 short statements, summed up in the Big Five traits. The statements come from a public research collection. Every answer is saved, so you can stop halfway, and a later try shows the numbers from the time before.',
      'Speed test: two minutes of finding a mark in a row of marks. It counts points instead of giving an IQ, and keeps your best run.',
      'Both are saved with your backup and your sync, like the other tests.'
    ]
  },
  {
    version: '1.42.0',
    date: '2026-12-21',
    changes: [
      'Four more tests next to the IQ test: a short IQ test of about 15 minutes, Figure reasoning, a Spatial test and a Memory test. Each keeps its own first result, and says how precise it is before you start.',
      'New kinds of puzzle: line overlays, folded and punched paper, and rows of digits and letters to sort. The figure and spatial tests also have more grids, odd ones out, turned shapes and cube nets than the IQ test alone.',
      'A memory row you leave by closing the app now counts as missed, so it can no longer be seen twice. Test results that arrive from another device stay when you finish a test on this one.',
      'Word search: every word of a round is now hidden in the grid. Before, a long word was sometimes left out, and that round could not set a best time.'
    ]
  },
  {
    version: '1.41.0',
    date: '2026-12-21',
    changes: [
      'New Tests tab with an IQ test. It takes about 45 minutes in five parts: reasoning, numbers, spatial sense, memory and words, with a break after each part. Every part starts with a practice puzzle that explains itself and does not count.',
      'The result gives an IQ for each part and one overall, each with the range it most likely falls in. Your first finished test is your main result; later ones are kept as practice. The test works in English and German.',
      'About this test says how the IQ is worked out and how precise it is, measured on simulated test takers: for 95 of 100 people the overall IQ lands within about 8 points of the true value.'
    ]
  },
  {
    version: '1.40.0',
    date: '2026-12-20',
    changes: [
      'A lesson now starts with up to two questions from earlier lessons that are due again. Answering them counts as part of today\'s review. "Skip to the lesson" hides them, and Settings can turn them off.',
      'Continue a course has an "Improve" button for each written unit. It copies a prompt that brings an older unit up to the new lesson standard: drawings, a look-back question in every quiz, picture descriptions and video searches. Your progress stays, because every lesson and question keeps its id.',
      '"Keeps slipping" on Review can copy a prompt that rewrites those questions. It tells the chat what you answered instead, so the new explanation goes straight at the mix-up. Import the reply and the questions keep their review history.',
      'A question now leaves "Keeps slipping" once you have answered it right on three days in a row. Before, it stayed on the list for good.'
    ]
  },
  {
    version: '1.39.0',
    date: '2026-12-19',
    changes: [
      'Lessons can have drawings. The course writer draws them, and they take your theme\'s colours, also in dark mode. Tap one to see it larger. If a drawing is broken, its description shows in its place.',
      'A suggested picture now has a "Find a free picture" button. It searches Wikimedia Commons and offers only freely licensed pictures. The one you pick stays in the lesson with its author and licence, and works offline once you have seen it. If a picture cannot load, the lesson says what it would have shown.',
      'A video suggestion opens a YouTube search, so a made-up link can no longer leave an empty space. A link to a video that does not exist turns into a search too.',
      'New courses are written better: each lesson opens with a question it answers, worked examples ask you to explain a step, and every quiz brings back one question from an earlier lesson. Under Structure you can choose how lessons explain: step by step, examples first, drawings first or through questions.',
      'Daily review asks only one of the questions that test the same idea each day, and it mixes lessons instead of asking one lesson at a time. Questions you keep forgetting are listed under "Keeps slipping", with a button that takes you back to the lesson.',
      'Units without quizzes no longer show "100% mastered", and every screen now shows the same course percentage.'
    ]
  },
  {
    version: '1.38.0',
    date: '2026-12-19',
    changes: [
      'Create a course ends with a Review step. It lists anything still missing, with a button that takes you there, shows your answers and copies the prompt. If the browser refuses to copy, the prompt appears in a box you can copy from by hand.',
      'The topic now comes first, and Next waits until a step is filled in, saying what is missing.',
      'After you import an outline, you see which units are written and get a button for the next unit\'s prompt.',
      'Home shows the courses you have started with their units, and the rest as cards you can start from. A unit with nothing to practise no longer counts as progress.',
      'The unit page has a mastery bar, and the unit list shows how far you are in each unit.',
      'Settings has a menu for jumping between sections and says "Saved" after each change. Older release notes are folded away.',
      'Three new themes: Blueprint, Chalk and Citrus. Buttons in the dark Board theme are easier to read, and every theme now passes a contrast check.',
      'If your browser blocks storage, Home and the Library say so instead of looking empty.'
    ]
  },
  {
    version: '1.37.0',
    date: '2026-12-16',
    changes: [
      'The ET review course has a new part, "Formeln merken": a 10-minute video in four clips that teaches every formula from four roots with memory hooks (Uri, Pui, ab über zu, the straw), then a quick test of eight questions.',
      'Each new clip stops with questions and comes with a cheat sheet, flashcards and a short quiz. Your progress in the course is kept when it updates.'
    ]
  },
  {
    version: '1.36.1',
    date: '2026-12-16',
    changes: [
      'The ET review film has new pictures for the letters, the index letters, the AC and cable symbols, the breaker, the Merkschema, the correction factors and the worked example: one idea at a time, in large writing that is easy to read on a phone.'
    ]
  },
  {
    version: '1.36.0',
    date: '2026-12-16',
    changes: [
      'New course: "Elektrotechnik: Gesamtwiederholung mit Probetest". A 19-minute review film in six clips, with questions that stop the video, German and English terms and memory tricks for every letter and formula.',
      'Worked tasks with the full solution for each topic, and a 26-question mock exam at the end.'
    ]
  },
  {
    version: '1.35.0',
    date: '2026-12-15',
    changes: [
      'Games has its own tab in the bottom bar on phones, in the middle. A dot on it means today\'s puzzle is still open.',
      'Settings moved from the bottom bar to the menu behind your initials, top right.',
      'On a computer, Games sits next to Explore in the top bar.',
      'The bottom bar\'s highlight slides to the tab you tap, the phone menu slides in and out, and menus open from their button. "Reduce interface motion" in Settings turns this off.',
      'The sidebar links have icons.'
    ]
  },
  {
    version: '1.34.0',
    date: '2026-12-14',
    changes: [
      'A public leaderboard for the games: chess by speed and all of chess together, puzzles, Puzzle Rush, Minesweeper, Sudoku, 2048, Five letters and the study games, for this week and for all time.',
      'After your first finished game the app asks once whether your results should count. You pick a name, shown with four numbers of its own. Games with help mode on never count.',
      'Tap a name to see that player\'s ratings, best results, achievements and recent games.',
      'On a big screen the board of the game you are playing sits next to it. A chess speed nobody has played yet shows all of chess instead.',
      'Your profile shows your studying and games at a glance. From there you can hide yourself, change your name or leave the leaderboard, which deletes your results from it.',
      'Help mode is off when a game starts.',
      'Board arrows are drawn as one solid shape, and knight moves get an L-shaped arrow.',
      'Chess moves and captures use recorded wooden board sounds.'
    ]
  },
  {
    version: '1.33.0',
    date: '2026-12-14',
    changes: [
      'A lesson video picks up where you left it, on any of your devices, and a video you watched to the end gets a tick here and on the unit page.',
      'Lesson videos have subtitles and a transcript. Tap a line of the transcript to hear it again.',
      'A strip under the video shows where its questions come. When a question stops the video, "Hear the last bit again" replays the part before it.',
      'The speed you pick and whether subtitles are on are kept for every video.',
      'Videos can be saved for watching without internet, one at a time or all of a course at once from its settings.',
      'On a first start the app opens dark, in the Board theme. A theme you already chose stays as it is.'
    ]
  },
  {
    version: '1.32.0',
    date: '2026-12-12',
    changes: [
      'Lessons can play their own video, and the video stops at set moments to ask a question. Your answer counts like any other, and a list under the video shows which questions you have answered. Tap one to go straight to it.',
      'Videos can play at 1×, 1.25× or 1.5× speed.',
      'The course "Elektrotechnik: Leistung, Effektivwert und Leitungsdimensionierung" now has a video in every lesson, 94 questions inside the videos, and a new first lesson on voltage, current and resistance.'
    ]
  },
  {
    version: '1.31.0',
    date: '2026-12-11',
    changes: [
      'The colour themes now differ in more than colour. Board has a dark bar and raised, chunky tiles. Paper reads like a printed book, with ruled lines and numbered lessons. Ink is black and white with square corners and heavy lines. Harbour has a deep teal bar, soft shadows and brass for mastered skills.',
      'Each theme has its own mastery colours, and the theme picker shows a small preview of the top bar.',
      'Wrong answers in a unit test now count as test answers, and skills that fade over time no longer lock a unit you had already opened.',
      'A locked lesson can no longer be practised from the unit page or the course outline. "Practise weak skills" stays hidden when every skill is mastered.',
      'Restoring a backup shows its chess games straight away, and the next sync no longer undoes it. Adding a deleted course again brings back its progress.',
      'Term lists: two terms with the same meaning are never offered as each other\'s wrong answer, and terms that start with # are kept.',
      'Drills accept 2.048 and /26, and a sync no longer restarts the problem you are on. The cheat sheet lists each term once, and exam readiness can reach 100% in courses with reading-only lessons.',
      'The daily puzzle and the daily Sudoku now change at your midnight. Several smaller fixes in Puzzle Rush, the study games, 2048, Minesweeper and rated chess games.'
    ]
  },
  {
    version: '1.30.0',
    date: '2026-12-10',
    changes: [
      'Days and nights in Blocky. A full day takes 20 minutes, and the light now fades into caves, under trees and behind walls.',
      'Make torches from coal and a stick to light up the dark, and a bed from planks and moss. Sleep in it to skip the night; it is also where you start again if you lose all your health.',
      'Mossbacks graze on the grass by day and give meat and moss. At night and deep in caves, glooms come hopping after you. Make a sword to fight them, and cook meat in the furnace.',
      'Two new achievements for Blocky nights.',
      'Fixed a sudden turn of the view in Blocky when the mouse is first captured.'
    ]
  },
  {
    version: '1.29.0',
    date: '2026-12-10',
    changes: [
      'Blocky has a survival mode. You start with nothing: hold to dig, and what you dig goes into your backpack.',
      'Turn logs into planks and sticks, build a workbench and a furnace, and make pickaxes, axes and shovels from wood, stone and iron. Better tools dig faster and wear out with use.',
      'Watch your health, food and air. Long falls hurt, water runs out of air, and apples and berries keep you fed.',
      'Two new achievements for Blocky survival.',
      'Blocky is now for computers only: it needs a keyboard and a mouse, so phones and tablets no longer list it.'
    ]
  },
  {
    version: '1.28.0',
    date: '2026-12-10',
    changes: [
      'Blocky on the Games page: walk, dig and build in a world made of blocks, with hills, trees, beaches, lakes and caves. Every world grows from a seed, so the same seed always gives the same land.',
      'This first version is the building mode: every block is free, and you can fly. Up to 20 worlds are kept, and each one saves where you stand and everything you built.',
      'On a computer you play with the keyboard and mouse; on a phone with a stick for walking, a drag to look around and a tap to dig or build.'
    ]
  },
  {
    version: '1.27.0',
    date: '2026-12-10',
    changes: [
      'New themes in Settings: Notebook, Board, Paper, Ink and Harbour. Each one changes the fonts and corners as well as the colours, in light and dark.',
      'Board gives the whole app the look of the Games page. Paper sets headings and lessons in a book typeface.',
      'If you had picked one of the old colour themes, the closest new one is chosen for you.',
      "Five letters on the Games page: guess an everyday five-letter word in six tries, in English or German. There is one word of the day for everyone, and practice words whenever you want more.",
      'Two new achievements for Five letters.',
      'Word guess: after picking a course, Enter sends your guess again instead of going to the course list.'
    ]
  },
  {
    version: '1.26.0',
    date: '2026-12-10',
    changes: [
      'Four study games on the Games page: Memory, Word search, Word guess and Hangman. They use the terms of the course you pick, or of one of its units.',
      'Memory pairs each term with its meaning. In Word search the list gives the meanings and you find the terms. Word guess and Hangman give you the meaning and you spell the term.',
      "After every round you see the terms with their meanings and a link to the lesson they come from.",
      "Help mode shows a letter, the word list or every card for a moment. Help rounds don't count for records or achievements.",
      'Four new achievements for the study games.'
    ]
  },
  {
    version: '1.25.0',
    date: '2026-12-09',
    changes: [
      'Three new games on the Games page: Minesweeper, Sudoku and 2048.',
      'Minesweeper has Easy, Medium and Hard. Your first tap is always safe. Hold a square or switch on Flag to mark a mine.',
      "Sudoku has four levels with pencil notes, plus a daily Sudoku that is the same for everyone. Without help, mistakes show once the grid is full.",
      'In 2048, swipe or use the arrow keys. You can keep going after 2048.',
      "Each game has a help mode (a safe square, a hint or an undo). Help games don't count for records or achievements.",
      'Unfinished games are saved, so you can close the app and carry on later. Nine new achievements for the three games.',
      'Fixed: the arrow keys stopped stepping through chess moves after you tapped a board setting switch.'
    ]
  },
  {
    version: '1.24.0',
    date: '2026-12-09',
    changes: [
      'Play a friend on one device. Pick names and a clock, and the board turns to whoever is to move. These games are saved and can be reviewed.',
      "The free board is now an analysis board: move both sides, see the engine's three best lines, step back and try other moves, paste a position, or play a bot from there.",
      "31 achievements for beating bots, wins, brilliant moves, puzzles, Puzzle Rush and daily streaks. Games with help mode on don't count."
    ]
  },
  {
    version: '1.23.0',
    date: '2026-12-09',
    changes: [
      'Chess has puzzles: about 4,000 of them from the free Lichess puzzle collection, with your own puzzle rating.',
      'Pick a theme (mate in 1, 2 or 3, forks, pins, endgames) or take them as they come.',
      'Puzzle Rush: solve as many as you can in 3 or 5 minutes, or without a clock, until three mistakes end the run.',
      'A daily puzzle, the same for everyone, with a count of the days you solved it in a row. It is on the Games page.'
    ]
  },
  {
    version: '1.22.0',
    date: '2026-12-09',
    changes: [
      'Chess now lives in a new Games section. Open it from Games in the menu.',
      'Every chess screen has a new dark look, with the board first and bigger buttons.',
      'On a phone a game fills the screen: the moves run along the top, and a bar at the bottom holds the menu, hints and the arrows to step through moves.',
      'Moves are written with small piece pictures, and each bot says hello before you start.',
      '"Hints and take-backs" is now called Help mode.'
    ]
  },
  {
    version: '1.21.0',
    date: '2026-12-07',
    changes: [
      'Chess has real wooden sounds for moves, captures, checks and castling, plus a bell when a game starts and ends. They are on by default and can be turned off in Board settings.',
      'Four new board colours (Wood, Ice, Coral and Night) and a new Modern piece set.',
      'Game review can look deeper. Choose Quick or Deep under the summary; Deep is more exact and can check an older review again.',
      'Move labels are fairer when you play the engine\'s second choice, and the game rating now also counts the result against your opponent.',
      'The review graph and summary fit the screen again on phones.'
    ]
  },
  {
    version: '1.20.0',
    date: '2026-12-07',
    changes: [
      'Chess ratings are now kept per speed (bullet, blitz, rapid, no timer). A new rating moves fast and shows a question mark until it settles.',
      'Before a rated game you see what a win, a draw or a loss would do. My games shows each rating with a graph, your record and your best win.',
      'New drawn chess pieces, and every move slides smoothly, castling and game review included. Animation speed and the old pieces are in Board settings.',
      'During a game, tap a move or use the arrow keys to look back, then return with Back to the game. The result pops up over the board.'
    ]
  },
  {
    version: '1.19.0',
    date: '2026-11-29',
    changes: [
      'A cleaner look on every screen: the logo sits on the left, every page title gets the same highlighter, and dropdowns and text boxes match the app.',
      'Settings and Profile sections have their heading inside the box. On a phone, Profile is shorter.',
      'The key to the mastery squares on a unit page folds away under "What the squares mean".',
      'A week with nothing done yet says so on Progress instead of showing empty bars.',
      'The Subnet solver\'s choices fit on a phone.'
    ]
  },
  {
    version: '1.18.0',
    date: '2026-11-29',
    changes: [
      'Sync stays signed in. Connect Google Drive once on each device; after that the app renews the sign-in by itself, even after you close it.',
      'If Google stops accepting the sign-in, the sync card says so and Sync now takes you back to Google.'
    ]
  },
  {
    version: '1.17.0',
    date: '2026-11-29',
    changes: [
      'Sync with Google Drive is on. Connect in Settings on your computer and your phone, and your courses and progress stay the same on both. The data goes into a hidden Courseify folder in your own Drive.'
    ]
  },
  {
    version: '1.16.1',
    date: '2026-11-21',
    changes: [
      'Search finds glossary terms too and shows what they mean, in the language you read the course in. Tap one to open the lesson that uses it.',
      'Formulas in search results and in the Anki or Quizlet export read as symbols (G = 1 / R) instead of formula code.',
      'The cheat sheet is also in the Library, in each course\'s ··· menu.'
    ]
  },
  {
    version: '1.16.0',
    date: '2026-11-20',
    changes: [
      'Make a course from a list of terms: paste lines like "RAM - Arbeitsspeicher" (or a Quizlet or Anki text export) into Import. Every term becomes a flashcard and three questions, eight terms to a lesson.',
      'Cheat sheet: every unit page links to one page with the key points, formulas, common mistakes and terms of the unit or the whole course. Print it or save it as a PDF.',
      'Read aloud: a button above each lesson reads its text with your device\'s voice, in the language you picked. It stops when you leave the lesson.',
      'Create a course now offers trace tables, SQL queries and command-line tasks as question types.',
      'Flashcards can be saved as a text file for Anki or Quizlet, and a deck exported that way imports back into Courseify as a term list.',
      'Press ? for the keyboard shortcuts (also in Settings).',
      'Screen readers: progress bars say what they measure, the days on Progress are read out, and the profile button is called by the name it shows.',
      'Home and Progress count skills the same way now. Progress says points instead of XP, and the reading font menu names the font the app uses.',
      'Phones: the start page shows today\'s work first, all four Chess tabs fit on the screen, and the Review page lines its cards up under their headings.'
    ]
  },
  {
    version: '1.15.0',
    date: '2026-11-14',
    changes: [
      'Search now looks inside lessons too. Type a word and it lists the lessons that mention it, with the sentence around it. On phones the search box is at the top of the menu.',
      'Flashcards: every course with cards has one shuffled deck on its unit page. A card you miss comes back a few cards later.',
      'With a keyboard, the number keys pick an answer and Enter checks it. "/" jumps to the search box.',
      'Code in answer options is shown as code. The backup reminder waits until there is progress to lose.'
    ]
  },
  {
    version: '1.14.1',
    date: '2026-11-03',
    changes: ['New course "Elektrotechnik kompakt": SI prefixes, the Workplaces Ordinance and the sine function in 11 short lessons, with a cheat sheet at the end.']
  },
  {
    version: '1.14.0',
    date: '2026-11-02',
    changes: [
      'A new look: calmer colours, softer shapes, a new font and a new app icon. Page titles get a yellow highlighter mark.',
      'Clearer wording on the start page, and the daily goal now counts plain points.',
      'The "Stuck?" tutor button in practice sets is gone. Hints and the full solution are still there.'
    ]
  },
  {
    version: '1.13.0',
    date: '2026-11-02',
    changes: [
      'Chess game review, rebuilt: it opens on a summary with the coach\'s verdict, the game graph with its key moments, accuracy, a game rating and a grade for the opening, middlegame and endgame.',
      'Move by move, the coach explains every move, good or bad: forks, pieces left hanging, mates, development, castling and more. "Best" shows the better move and "Show follow-up" plays out what happens next.',
      'Accuracy now counts sharp positions more than calm ones, so blunders weigh as they should. Jump between key moments with the dotted arrows.',
      'On phones the coach sits above the board and the step buttons stay in reach.',
      'Dark mode: the profile band, the unit page and tip boxes no longer stay light grey.'
    ]
  },
  {
    version: '1.12.0',
    date: '2026-10-25',
    changes: [
      'Five new courses: SQL-Detektiv (write real SQL queries in the app), Programmieren (trace tables, pseudocode and Python), Linux Kommandozeile (a practice terminal where nothing can break), IT-Sicherheit and Wirtschaft und Rechnen.',
      'New question kinds: SQL queries checked against a model table, trace tables you fill in, and a practice shell with its own file tree.',
      'New tools in Drills: a hash lab, a password strength check and a network plan builder with the critical path.'
    ]
  },
  {
    version: '1.11.0',
    date: '2026-10-24',
    changes: [
      'New in Drills: a subnet solver with one box each for network, first and last host, broadcast, host count and mask (also subnet size, same network? and exam tasks), IPv6 drills, and bit tiles you tap.',
      'New in Drills: follow a web page request packet by packet, a mini terminal (ipconfig, ping, arp, nslookup, tracert) and a capture reader.',
      'Lessons start with a guess-first warm-up made from their own questions, a right answer can ask "Why?" in your own words first, and worked examples hide their last steps as you get better.',
      'Picture cards: parts of a picture are covered, uncover them or test yourself.',
      'Study habit: write when you will study, pick rest days, earn streak freezes, and add a repeating reminder to your calendar.',
      'Exam date: a readiness bar, the exam course first, and every card once more in the last days.',
      'Phones: every control is at least 24 px, a field you type in never hides behind the bottom bar, the side menu keeps keyboard focus inside, and chess board sounds follow the Sounds setting.',
      'Matching and ordering questions with repeated texts are graded by text.'
    ]
  },
  {
    version: '1.10.0',
    date: '2026-10-24',
    changes: [
      'Chess: dragging a piece is smooth now, and stepping through a game review no longer scrolls the page.',
      'Chess: premoves work through other pieces, so you can premove a recapture. The bot no longer waits behind a game review, and a stuck engine starts again by itself.',
      'Chess: pieces no longer slide again when you touch one, long press draws only on empty squares, and a hint that comes too late is dropped.',
      "Today's review asks the questions again instead of showing your old answers, and reviews are ready in the morning of the day they are due.",
      'Numbers with thousands dots (349.000) and words typed without umlauts (Schluessel) count as right.',
      'Going back returns to where you were on the page, the side menu closes when you pick a page, and pop-up messages stay clear of the Check button.',
      'Fixes for restoring from the trash, syncing reviews between devices, the date after midnight and saving on iPhone.'
    ]
  },
  {
    version: '1.9.1',
    date: '2026-10-24',
    changes: ['"Create a course" and "Import" are now in the side menu, so they are easy to find on a phone.']
  },
  {
    version: '1.9.0',
    date: '2026-10-24',
    changes: [
      'Chess: 29 bots from 100 to 3200 Elo, each with a style (aggressive, defensive, loves the queen, pushes pawns, trades pieces, positional or unpredictable) and favourite openings. They talk to you during the game. Or make a custom bot at any strength.',
      'Play with a clock: bullet, blitz, rapid or no timer at all, with increments. Premove while the bot thinks.',
      'Draw on the board like on chess.com: right-click a square to colour it, right-drag for an arrow (Shift green, Ctrl red, Alt blue). On a phone, press and hold, then drag.',
      'Board settings: five board colours, legal-move dots, coordinates, sounds, piece animation, premoves and auto-queen.',
      'Move, capture and check sounds, captured pieces next to each player, flip the board, offer a draw, and abort a game before your first move.',
      'Play without hints to get a bot rating that goes up and down with your results. It syncs between your devices too.'
    ]
  },
  {
    version: '1.8.0',
    date: '2026-10-23',
    changes: [
      'Sync between your PC and your phone through your own Google Drive: connect once on each device in Settings, and your courses, progress, mastery, reviews, chess games and drills stay the same on both. It syncs by itself when you open the app and when you leave it. Progress from both devices is combined, nothing is overwritten.',
      'When a new version of the app brings updated built-in courses, they now update by themselves. Your progress stays.'
    ]
  },
  {
    version: '1.7.1',
    date: '2026-10-23',
    changes: ['Fixed: short messages at the bottom of the screen (such as "2 milestones reached") wrapped into a narrow column on phones.']
  },
  {
    version: '1.7.0',
    date: '2026-10-23',
    changes: [
      'Chess: play against 13 bots from 250 to 3000 Elo. After the game you get a full review: go through it move by move, from brilliant moves to blunders, with the best move shown on the board and your accuracy. Plus endgame drills and a free board.',
      'Drills: endless practice with new numbers every time. Number systems, storage units, download times and subnets for IT; equations, percent, fractions, powers of ten, Ohm\'s law, quadratic equations and straight lines for maths. Each problem has a worked solution you can open step by step. There is also a graph plotter with sliders.',
      'New kinds of questions: written answers you compare with a model answer, questions where you tap the right spot on a picture, and programming exercises in Python or JavaScript that run in the app and are checked by tests.',
      'Mock exam: a timed test from a whole course, with no hints, graded at the end. Set an exam date for a course and the start page plans your learning and review time up to that day.',
      'A weekly report and milestones on the Progress page.',
      'Lessons can show formulas, diagrams and graphs with sliders. Technical terms are underlined; tap one to see what it means.',
      'Report a question that seems wrong. The course settings collect your reports and give you one prompt to have them fixed, and the answer is imported back in one step.',
      'Share a course as a file from the library. When you create a course, you can add text files as material, and pick the new "IT and networks" or "Maths" starting points.',
      'The courses IT-Systeme, Elektrotechnik and Datenbanken now have a glossary in German and English; IT-Systeme and Elektrotechnik also get drills and graphs.'
    ]
  },
  {
    version: '1.6.0',
    date: '2026-10-21',
    changes: [
      'Three new courses come with the app: "Datenbanken: ER-Modell, Schlüssel und Tabellen", "Elektrotechnik: Strom, Leistung und Wechselspannung" and "IT-Systeme: EVA-Modell, Einheiten und Zahlensysteme". All three are in German and English: switch explanations, questions and answers with the language button in each lesson.',
      'Flashcards switch language too when a course has them in both languages.',
      'Diagrams and code in lessons fit on a phone screen without scrolling sideways.',
      '"IT-Systeme" replaces "Zahlensysteme, Einheiten und Speicher" with more practice and the full EVA model with interfaces. A copy you already have stays in your library until you delete it.'
    ]
  },
  {
    version: '1.5.0',
    date: '2026-10-21',
    changes: [
      'Two new courses come with the app: "Zahlensysteme, Einheiten und Speicher" and "Das Pflichtenheft verstehen".',
      'Courses that come with the app are now in your library from the start, no need to add them. If you delete one, it stays deleted; you can add it again from Ready-made courses.'
    ]
  },
  {
    version: '1.4.3',
    date: '2026-10-20',
    changes: [
      'Fixed: "Next question" jumped to the top of the page. It now scrolls to the next question, just under the header.'
    ]
  },
  {
    version: '1.4.2',
    date: '2026-10-20',
    changes: [
      'Fixed: a lesson could stay locked for good after missing several questions. A missed question now counts again once you get it right on the first try in a later practice set.',
      'Fixed: "Practise weak skills" opened questions that were already marked as solved. Every practice set now starts fresh.'
    ]
  },
  {
    version: '1.4.1',
    date: '2026-10-20',
    changes: [
      'Fixed: "Practise mistakes only" showed the missed questions as already finished. Each one now starts fresh, with a new board for chess puzzles, so you can really try it again.'
    ]
  },
  {
    version: '1.4.0',
    date: '2026-10-20',
    changes: [
      'Chess: a new ready-made course, "Chess: from improver to 1000", with 17 lessons and 118 puzzles from real games (Lichess puzzle database). Add it from Home or the Library.',
      'Chess puzzles: play the moves on the board, the opponent answers, and a wrong move is taken back so you can try again. Hints mark the piece and then the move.',
      'Worked examples on the board: step through the moves with a note, arrows and marked squares at every step.',
      'Play positions out against the computer, with five strengths from Beginner to Strongest, take-backs and a "show a good move" hint.',
      'The Chess board page: full games against the computer as White or Black, or from any position you paste in.',
      'The course builder has a "Learn chess" preset, so a chat AI can make chess courses with boards and puzzles.'
    ]
  },
  {
    version: '1.3.0',
    date: '2026-10-17',
    changes: [
      'Course settings: give each course its own learning settings, for example exam prep for one subject and relaxed for another. Open a course and choose Course settings.',
      'Layouts in Settings: Standard, Simple (one column, big buttons, a tab bar), Detailed (memory strength, points, question counts and reading time) and Compact (more on one screen).',
      'Use the desktop layout on a phone or tablet if you prefer it.',
      'Phones get a tab bar at the bottom for Courses, Review, Library, Progress and Settings.',
      'Phone fixes: the library search box, bigger checkboxes, no zooming in when you tap a text field, and the activity calendar opens at the latest weeks.'
    ]
  },
  {
    version: '1.2.0',
    date: '2026-10-17',
    changes: [
      'Settings has a new "How you learn" section: pick Balanced, Exam prep, Deep understanding or Relaxed, or set every option yourself.',
      'Choose how much to remember (80-95%): the review schedule adapts.',
      'Brain dump after every lesson and unit: write what you remember, see which key points you covered, and fill the gaps.',
      'Explain it simply (the Feynman technique): explain a lesson in plain words, spot jargon, and let an AI ask you follow-up questions.',
      'Recall first: multiple choice can hide the options until you have thought of the answer.',
      'Practice sets mix in questions from earlier lessons.',
      'Small typos in typed answers can be forgiven, and hints can be switched off for exam practice.',
      'A daily goal, an "in a row" counter, a celebration when a skill levels up, and optional soft sounds.',
      'Progress shows how well your confidence matches your results.',
      'Reading options: an easier-to-read font and wider line spacing.'
    ]
  },
  {
    version: '1.1.0',
    date: '2026-10-17',
    changes: [
      'Spaced review for every question: what you answer comes back just before you would forget it, with a daily limit so a break never turns into a pile.',
      'Today on Home: see what is due for review and carry on with your course in one tap.',
      'How sure are you? Mark Sure, Not sure or Guessing before you check. Mistakes you were sure about come back sooner.',
      'Course challenge: mixed questions from the whole course, the way to reach Mastered.',
      'Mastered skills fade back to Proficient if you do not review them, and a "Review soon" mark shows which ones.',
      'Warm-up questions: guess before a lesson starts, which helps it stick.',
      'Course builder: a Check prompt for a second opinion on every unit, plus better questions (more variants, find-the-mistake, solved-then-your-turn examples) and "Read more" sources.'
    ]
  },
  {
    version: '1.0.0',
    date: '2026-10-15',
    changes: [
      'The app is now called Courseify, with a new icon.',
      'A new look throughout: Explore by subject, a course sidebar, unit pages with mastery squares, and cleaner lessons, practice and review.',
      'Progress shows your mastery by subject, course and unit, and which skills to practise next.',
      'Lesson videos play right inside the lesson.',
      'A new course builder: answer six steps and get prompts for the outline, every unit and the final exam, written to produce better courses.',
      'German and English courses get a language switch inside each lesson.',
      'Removed the notebook and private question notes to keep things focused.'
    ]
  },
  {
    version: '0.8.0',
    date: '2026-10-14',
    changes: [
      'New Home screen, "My courses": a greeting with your week streak, level and skills, your profile header, and one card per course.',
      'Each course card lists its units with a mastery mark, a status line and a Resume or Start button; a unit row jumps straight into that unit.',
      'One shared mastery style (label, colour, mark) now drives every mastery indicator, so all colour themes stay consistent.'
    ]
  },
  {
    version: '0.7.0',
    date: '2026-10-14',
    changes: [
      'Practice sets: every lesson can be practised as a skill - a set of questions that puts what you missed first, then what you have not tried yet.',
      'Spaced re-review: a question you get wrong comes back in a day, then in three, then in seven, and a variant of the same question is preferred when one exists.',
      'Gating is now a setting: keep lessons locked in order, or open everything at once while still showing the recommended mastery and the jump to your weakest skill.'
    ]
  },
  {
    version: '0.6.0',
    date: '2026-10-14',
    changes: [
      'Mastery: every lesson is a skill that earns 0-100 mastery points, with tiers from Not started to Mastered.',
      'Gating: lessons, module tests and modules unlock in order, and a locked item always shows the requirement, your current value and a jump to the weakest skill.',
      'Quiz flow: wrong answers no longer advance, hints are progressive steps, and every set ends with a results screen.',
      'Results screen: first-try score, per-skill mastery change, a module mastery bar, and the mistakes you made with the full explanation.'
    ]
  },
  {
    version: '0.5.0',
    date: '2026-10-11',
    changes: [
      'Add a personal learning dashboard, profile menu and editable local profile.',
      'Add four complete colour palettes, activity-calendar labels, custom course levels and a dismissible backup reminder.'
    ]
  },
  {
    version: '0.4.0',
    date: '2026-10-11',
    changes: [
      'Rework the library into a resume-first course list and give lessons a calmer, wider reading layout.',
      'Add a searchable notebook for lesson and question notes, saved lessons, and Markdown export.',
      'Add interactive flashcard decks, a distraction-reduced focus mode, and lesson keyboard shortcuts.'
    ]
  },
  {
    version: '0.3.0',
    date: '2026-10-11',
    changes: [
      'Add private notes to lessons and individual quiz questions; notes are included in backups.',
      'Search the course library, edit course tags, and sort by recent activity, title or progress.',
      'Refresh the app shell, lesson reader, quiz cards, library and controls for a clearer, more comfortable study experience.'
    ]
  },
  {
    version: '0.2.0',
    date: '2026-10-11',
    changes: [
      'New left-sidebar layout, with the current course outline under the navigation.',
      'Colour themes now recolour the whole app, each with a full light and dark palette.',
      'Review screen: practise only the questions you got wrong.',
      'Deleting a course moves it to Trash, with undo and a 30-day grace period.',
      'Backup reminder that shows how long ago you last exported a backup.',
      'Settings shows the version number and this list of changes.'
    ]
  },
  {
    version: '0.1.0',
    date: '2026-10-10',
    changes: ['First release: import course packs, read lessons, answer quizzes, track streaks and XP.']
  }
];

/** The change list for one version, or undefined if that version is not recorded. */
export function changelogFor(version: string): ChangelogEntry | undefined {
  return CHANGELOG.find((entry) => entry.version === version);
}
