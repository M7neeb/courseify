// Must run before anything reads the address: it takes the Google sign-in out of it.
import './ui/sync/redirect.ts';
import { mount } from 'svelte';
// Source Sans 3 for all text, JetBrains Mono for code. Both bundled so the app works offline
// (Latin + Latin Extended covers German).
import '@fontsource/source-sans-3/latin-400.css';
import '@fontsource/source-sans-3/latin-400-italic.css';
import '@fontsource/source-sans-3/latin-600.css';
import '@fontsource/source-sans-3/latin-700.css';
import '@fontsource/source-sans-3/latin-ext-400.css';
import '@fontsource/source-sans-3/latin-ext-600.css';
import '@fontsource/source-sans-3/latin-ext-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
// Headings and reading text of the Paper theme. Downloaded only when that theme is on.
import '@fontsource/source-serif-4/latin-400.css';
import '@fontsource/source-serif-4/latin-400-italic.css';
import '@fontsource/source-serif-4/latin-600.css';
import '@fontsource/source-serif-4/latin-700.css';
import '@fontsource/source-serif-4/latin-ext-400.css';
import '@fontsource/source-serif-4/latin-ext-600.css';
import '@fontsource/source-serif-4/latin-ext-700.css';
// The optional reading font (Settings > Reading) and the Harbour theme. Downloaded only when used.
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/atkinson-hyperlegible/latin-ext-400.css';
import '@fontsource/atkinson-hyperlegible/latin-ext-700.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow/latin-ext-400.css';
import '@fontsource/barlow/latin-ext-600.css';
import '@fontsource/barlow/latin-ext-700.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-ext-600.css';
import './styles/fonts.css';
// Formulas (KaTeX): its fonts are bundled too, so maths shows offline.
import 'katex/dist/katex.min.css';
import './app.css';
import './styles/theme.css';
import './styles/layouts.css';
import './styles/themes.css';
import './styles/chess.css';
import './styles/games.css';
import './styles/leaderboard.css';
import './styles/tests.css';
import './styles/notes.css';
import './styles/my-cards.css';
import './styles/resistor.css';
import './styles/grades.css';
import './styles/homework.css';
import './styles/calendar.css';
import './styles/focus.css';
import './styles/school.css';
import './styles/look.css';
import './styles/say.css';
import './styles/ask.css';
import './blocks/index.ts';
import App from './App.svelte';
import { reloadWhenUpdated } from './ui/reloadWhenUpdated.ts';
import { installKeepFieldVisible } from './ui/keepFieldVisible.ts';

reloadWhenUpdated();
const app = mount(App, { target: document.getElementById('app')! });
installKeepFieldVisible();

export default app;
