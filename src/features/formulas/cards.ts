// Formulas as flashcards: the name in front, the formula with its signs behind.

import { formulaTex, mainOf, type Formula } from '../../core/formulas/formula.ts';
import { addOwnCards } from '../../core/ownCardsStore.svelte.ts';
import { app, showToast } from '../../core/state.svelte.ts';
import { t } from '../../i18n/i18n.ts';

export async function formulasToCards(list: readonly Formula[], deck: string): Promise<void> {
  const lang = app.settings.uiLanguage;
  const cards = list.map((f) => ({
    front: t('formulas.cardFront', { name: f[lang] }),
    back: `$${formulaTex(f, mainOf(f), lang)}$\n\n${Object.values(f.vars).map((v) => `$${v.tex}$: ${v[lang]}`).join('  \n')}`
  }));
  const { added } = await addOwnCards(cards, deck);
  showToast(added === 0 ? t('formulas.cardsThere') : t(added === 1 ? 'formulas.cardsAddedOne' : 'formulas.cardsAdded', { n: added, deck }));
}
