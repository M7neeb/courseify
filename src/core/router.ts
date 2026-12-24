import { isDay } from './listRecords.ts';
import { OTHER_TESTS, TEST_IDS, type ArcadeGame, type ChessView, type Route } from './types.ts';

export function formatHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/home';
    case 'library':
      return '#/library';
    case 'import':
      return '#/import';
    case 'add':
      return `#/add/${route.data}`;
    case 'prompt':
      return '#/prompt';
    case 'settings':
      if (route.section) return `#/settings/section/${encodeURIComponent(route.section)}`;
      return route.courseId ? `#/settings/${encodeURIComponent(route.courseId)}` : '#/settings';
    case 'profile':
      return '#/profile';
    case 'stats':
      return '#/stats';
    case 'review':
      return '#/review';
    case 'games':
      if (!route.game) return '#/games';
      return route.daily ? `#/games/${route.game}/daily` : `#/games/${route.game}`;
    case 'leaderboard':
      return route.board ? `#/games/leaderboard/${encodeURIComponent(route.board)}` : '#/games/leaderboard';
    case 'gamer':
      return `#/games/players/${encodeURIComponent(route.id)}`;
    case 'play':
      if (!route.view || route.view === 'bots') return '#/play';
      return route.id ? `#/play/${route.view}/${encodeURIComponent(route.id)}` : `#/play/${route.view}`;
    case 'drills':
      return route.id ? `#/drills/${encodeURIComponent(route.id)}` : '#/drills';
    case 'notebook':
      return ['#/notebook', ...[route.subject, route.page].flatMap((x) => (x === undefined ? [] : [encodeURIComponent(x)]))].join('/');
    case 'calc':
      return route.id ? `#/calc/${encodeURIComponent(route.id)}` : '#/calc';
    case 'formulas':
      return route.id ? `#/formulas/${encodeURIComponent(route.id)}` : '#/formulas';
    case 'gallery':
      return route.id ? `#/gallery/${encodeURIComponent(route.id)}` : '#/gallery';
    case 'session':
      return '#/session';
    case 'focus':
      return '#/focus';
    case 'calendar':
      return route.day ? `#/calendar/${route.day}` : '#/calendar';
    case 'subjects':
      return route.key ? `#/subjects/${encodeURIComponent(route.key)}` : '#/subjects';
    case 'school':
      return '#/school';
    case 'timetable':
      return '#/timetable';
    case 'homework':
      if (route.scope) return `#/homework/topics/${encodeURIComponent(route.scope)}`;
      if (route.paper) return `#/homework/test/${encodeURIComponent(route.paper)}`;
      return route.plan ? `#/homework/plan/${encodeURIComponent(route.plan)}` : '#/homework';
    case 'grades':
      return '#/grades';
    case 'mycards':
      if (route.ready !== undefined) return `#/my-cards/ready${route.ready ? `/${encodeURIComponent(route.ready)}` : ''}`;
      if (route.add) return `#/my-cards/new/${route.add}`;
      if (route.picture) return `#/my-cards/picture/${encodeURIComponent(route.picture)}${route.deck === undefined ? '' : `/${encodeURIComponent(route.deck)}`}`;
      return ['#/my-cards', route.study ? 'study' : route.way && route.deck !== undefined ? route.way : route.deck !== undefined ? 'deck' : '', route.deck === undefined ? '' : encodeURIComponent(route.deck)].filter(Boolean).join('/');
    case 'notes':
      return '#/notes';
    case 'trash':
      return '#/trash';
    case 'tests':
      if (!route.test) return '#/tests';
      if (!route.view) return `#/tests/${route.test}`;
      return route.view === 'result' && route.id ? `#/tests/${route.test}/result/${encodeURIComponent(route.id)}` : `#/tests/${route.test}/${route.view}`;
    case 'exercise':
      return `#/exercise/${encodeURIComponent(route.courseId)}/${encodeURIComponent(route.skillId)}`;
    case 'challenge':
      return `#/challenge/${encodeURIComponent(route.courseId)}`;
    case 'cards':
      return `#/cards/${encodeURIComponent(route.courseId)}`;
    case 'sheet':
      return route.moduleId
        ? `#/sheet/${encodeURIComponent(route.courseId)}/${encodeURIComponent(route.moduleId)}`
        : `#/sheet/${encodeURIComponent(route.courseId)}`;
    case 'exam':
      return `#/exam/${encodeURIComponent(route.courseId)}${route.taskId ? `/${encodeURIComponent(route.taskId)}` : ''}`;
    case 'unit':
      return `#/unit/${encodeURIComponent(route.courseId)}/${encodeURIComponent(route.moduleId)}`;
    case 'player': {
      const base = `#/course/${encodeURIComponent(route.courseId)}`;
      return route.lessonId ? `${base}/${encodeURIComponent(route.lessonId)}` : base;
    }
  }
}

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [first, second, third] = parts;
  // 'dashboard' is the route this screen used to live at; keep old links working.
  if (first === 'home' || first === 'dashboard') return { name: 'home' };
  if (first === 'library') return { name: 'library' };
  if (first === 'import') return { name: 'import' };
  if (first === 'add') return second ? { name: 'add', data: second } : { name: 'import' };
  if (first === 'prompt') return { name: 'prompt' };
  if (first === 'settings' && second === 'section' && third) return { name: 'settings', section: decodeURIComponent(third) };
  if (first === 'settings') return second ? { name: 'settings', courseId: decodeURIComponent(second) } : { name: 'settings' };
  if (first === 'profile') return { name: 'profile' };
  if (first === 'stats') return { name: 'stats' };
  if (first === 'review') return { name: 'review' };
  if (first === 'session') return { name: 'session' };
  if (first === 'focus') return { name: 'focus' };
  if (first === 'calendar') return isDay(second) ? { name: 'calendar', day: second } : { name: 'calendar' };
  if (first === 'subjects') return second ? { name: 'subjects', key: decodeURIComponent(second) } : { name: 'subjects' };
  if (first === 'school') return { name: 'school' };
  if (first === 'timetable') return { name: 'timetable' };
  if (first === 'homework' && second === 'test' && third) return { name: 'homework', paper: decodeURIComponent(third) };
  if (first === 'homework' && second === 'topics' && third) return { name: 'homework', scope: decodeURIComponent(third) };
  if (first === 'homework') return second === 'plan' && third ? { name: 'homework', plan: decodeURIComponent(third) } : { name: 'homework' };
  if (first === 'grades') return { name: 'grades' };
  if (first === 'my-cards') {
    const deck = third ? { deck: decodeURIComponent(third) } : {};
    if (second === 'picture' && third) return { name: 'mycards', picture: decodeURIComponent(third), ...(parts[3] ? { deck: decodeURIComponent(parts[3]) } : {}) };
    if (second === 'ready') return { name: 'mycards', ready: third ? decodeURIComponent(third) : '' };
    if (second === 'new') return { name: 'mycards', add: third === 'many' || third === 'picture' ? third : 'one' };
    if (second === 'study') return { name: 'mycards', study: true, ...deck };
    if ((second === 'learn' || second === 'test' || second === 'dictate') && third) return { name: 'mycards', way: second, ...deck };
    return second === 'deck' ? { name: 'mycards', ...deck } : { name: 'mycards' };
  }
  if (first === 'notes') return { name: 'notes' };
  if (first === 'trash') return { name: 'trash' };
  if (first === 'tests') {
    const test = [...TEST_IDS, ...OTHER_TESTS].find((id) => id === second);
    if (!test) return { name: 'tests' };
    const fourth = parts[3];
    if (third === 'run' || (third === 'about' && test === 'iq')) return { name: 'tests', test, view: third };
    if (third === 'result' && fourth) return { name: 'tests', test, view: 'result', id: decodeURIComponent(fourth) };
    return { name: 'tests', test };
  }
  if (first === 'notebook') return { name: 'notebook', ...(second ? { subject: decodeURIComponent(second) } : {}), ...(second && third ? { page: decodeURIComponent(third) } : {}) };
  if (first === 'calc') return second ? { name: 'calc', id: decodeURIComponent(second) } : { name: 'calc' };
  // The plotter lived among the drills before there was a calculator.
  if (first === 'drills' && second === 'graph') return { name: 'calc', id: 'plot' };
  if (first === 'formulas') return second ? { name: 'formulas', id: decodeURIComponent(second) } : { name: 'formulas' };
  if (first === 'gallery') return second ? { name: 'gallery', id: decodeURIComponent(second) } : { name: 'gallery' };
  if (first === 'drills') return second ? { name: 'drills', id: decodeURIComponent(second) } : { name: 'drills' };
  if (first === 'games') {
    if (second === 'leaderboard') return third ? { name: 'leaderboard', board: decodeURIComponent(third) } : { name: 'leaderboard' };
    if (second === 'players' && third) return { name: 'gamer', id: decodeURIComponent(third) };
    const game = second as ArcadeGame;
    const known: ArcadeGame[] = ['minesweeper', 'sudoku', '2048', 'memory', 'wordsearch', 'wordguess', 'hangman', 'five', 'blocky', 'course', 'boss', 'duel'];
    if (!known.includes(game)) return { name: 'games' };
    return game === 'sudoku' && third === 'daily' ? { name: 'games', game, daily: true } : { name: 'games', game };
  }
  if (first === 'play') {
    const views: ChessView[] = ['bots', 'game', 'review', 'games', 'endgames', 'endgame', 'board', 'puzzles', 'rush', 'daily', 'analysis', 'friend', 'achievements'];
    const view = views.find((v) => v === second);
    if (!view || view === 'bots') return { name: 'play' };
    // A game, a review and an endgame drill need their id; without one, show the list.
    if (view === 'game' || view === 'review') return third ? { name: 'play', view, id: decodeURIComponent(third) } : { name: 'play', view: 'games' };
    if (view === 'friend' || view === 'analysis') return third ? { name: 'play', view, id: decodeURIComponent(third) } : { name: 'play', view };
    if (view === 'endgame') return third ? { name: 'play', view, id: decodeURIComponent(third) } : { name: 'play', view: 'endgames' };
    return { name: 'play', view };
  }
  if (first === 'exercise' && second && third) {
    return { name: 'exercise', courseId: decodeURIComponent(second), skillId: decodeURIComponent(third) };
  }
  if (first === 'challenge' && second) return { name: 'challenge', courseId: decodeURIComponent(second) };
  if (first === 'cards' && second) return { name: 'cards', courseId: decodeURIComponent(second) };
  if (first === 'sheet' && second) {
    const courseId = decodeURIComponent(second);
    return third ? { name: 'sheet', courseId, moduleId: decodeURIComponent(third) } : { name: 'sheet', courseId };
  }
  if (first === 'exam' && second) return { name: 'exam', courseId: decodeURIComponent(second), ...(third ? { taskId: decodeURIComponent(third) } : {}) };
  if (first === 'unit' && second && third) {
    return { name: 'unit', courseId: decodeURIComponent(second), moduleId: decodeURIComponent(third) };
  }
  if (first === 'course' && second) {
    const courseId = decodeURIComponent(second);
    return third ? { name: 'player', courseId, lessonId: decodeURIComponent(third) } : { name: 'player', courseId };
  }
  return { name: 'home' };
}
