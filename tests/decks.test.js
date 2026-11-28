import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTIVE_DECK_KEY, DECKS_KEY, DEFAULT_DECK_NAME, createDecks, normalizeDeck, normalizeDecks,
} from '../js/decks.js';
import { DARK_INK, LIGHT_INK, contrastRatio, inkFor } from '../js/color.js';
import { LANGUAGES, isLanguage, language } from '../js/languages.js';
import { createCards } from '../js/cards.js';
import { createStorage } from '../js/storage.js';
import { createUI } from '../js/ui.js';
import { createSearchController } from '../js/search.js';
import { deckSummary, getDeckDeleteCopy } from '../js/deck-sheet.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

function makeDecks(initial) {
  let tick = 1000;
  let seed = 0.1;
  const localStorage = memoryStorage(initial);
  const decks = createDecks({ localStorage, now: () => tick++, random: () => (seed += 0.1) });
  return { decks, localStorage };
}

test('card text picks dark ink on light pastels and white on dark colors', () => {
  for (const pastel of ['#f5e3c4', '#f2f9ff', '#e0d5b9', '#c2d4e6']) {
    assert.equal(inkFor(pastel), DARK_INK, pastel);
    assert.ok(contrastRatio(pastel, DARK_INK) >= 4.5, `${pastel} reads well`);
  }
  for (const dark of ['#1f2430', '#2f6fb1', '#7b5548']) assert.equal(inkFor(dark), LIGHT_INK, dark);
  assert.equal(inkFor('not-a-color'), LIGHT_INK);
});

test('the language list has unique codes and unknown codes still get a label', () => {
  assert.equal(new Set(LANGUAGES.map((l) => l.code)).size, LANGUAGES.length);
  assert.ok(LANGUAGES.length >= 30);
  assert.ok(isLanguage('de') && !isLanguage('xx'));
  assert.deepEqual(language('xx'), { code: 'xx', name: 'XX', flag: '🌐' });
});

test('decks normalize names and languages and never translate into the same language', () => {
  assert.deepEqual(
    normalizeDeck({ id: 'd 1!', name: '  Nemčina ', lang: 'de', native: 'de', createdAt: 5 }),
    { id: 'd1', name: 'Nemčina', lang: 'de', native: 'sk', createdAt: 5 }
  );
  assert.throws(() => normalizeDeck({ id: 'x', name: '   ' }), /Invalid deck/);
  assert.equal(normalizeDecks([{ id: 'a', name: 'A' }, { id: 'a', name: 'B' }]).length, 1);
});

test('the first load creates one deck from the old translation languages', () => {
  const { decks, localStorage } = makeDecks();
  // The old settings translated the Slovak front into the Italian back.
  const list = decks.load({ source: 'sk', target: 'it' });
  assert.equal(list.length, 1);
  assert.equal(list[0].name, DEFAULT_DECK_NAME);
  assert.equal(list[0].native, 'sk');
  assert.equal(list[0].lang, 'it');
  assert.deepEqual(decks.translationLanguages(), { source: 'sk', target: 'it' });
  assert.equal(localStorage.getItem(ACTIVE_DECK_KEY), list[0].id);
  assert.equal(JSON.parse(localStorage.getItem(DECKS_KEY)).length, 1);
});

test('a new user without old languages starts with English to Slovak', () => {
  const { decks } = makeDecks();
  decks.load(null);
  assert.deepEqual(decks.translationLanguages(), { source: 'sk', target: 'en' });
});

test('decks can be added, switched, renamed and removed, but never the last one', () => {
  const { decks, localStorage } = makeDecks();
  const [first] = decks.load(null);
  const spanish = decks.add({ name: 'Španielčina', lang: 'es', native: 'sk' });
  assert.ok(decks.setActive(spanish.id));
  assert.deepEqual(decks.translationLanguages(), { source: 'sk', target: 'es' });
  assert.equal(decks.update(spanish.id, { name: 'ES' }).name, 'ES');
  assert.equal(decks.setActive('missing'), false);

  // Reloading keeps the decks and the active one.
  const again = createDecks({ localStorage });
  again.load(null);
  assert.equal(again.activeId(), spanish.id);

  assert.ok(decks.remove(spanish.id));
  assert.equal(decks.activeId(), first.id, 'removing the active deck falls back to another');
  assert.equal(decks.remove(first.id), false);
});

test('decks saved by the first release, learning Slovak, are turned the right way once', () => {
  const { decks, localStorage } = makeDecks({
    [DECKS_KEY]: JSON.stringify([
      { id: 'a', name: 'Moje karty', lang: 'sk', native: 'it' },
      { id: 'b', name: 'Nemčina', lang: 'de', native: 'sk' },
    ]),
  });
  decks.load(null);
  assert.deepEqual(decks.list().map((d) => [d.id, d.native, d.lang]), [['a', 'sk', 'it'], ['b', 'sk', 'de']]);
  // Once migrated, a deck the user really set to learn Slovak stays as it is.
  decks.update('b', { lang: 'sk', native: 'en' });
  const again = createDecks({ localStorage });
  again.load(null);
  assert.equal(again.get('b').lang, 'sk');
});

test('an import replaces the decks and keeps its active deck when it exists', () => {
  const { decks } = makeDecks();
  decks.load(null);
  assert.ok(decks.replaceAll([{ id: 'x', name: 'X', lang: 'it', native: 'sk' }, { id: 'y', name: 'Y' }], 'y'));
  assert.deepEqual(decks.list().map((d) => d.id), ['x', 'y']);
  assert.equal(decks.activeId(), 'y');
  assert.equal(decks.replaceAll([]), false, 'an empty list keeps the current decks');
});

function cardsModel(initial = []) {
  let stored = initial;
  return createCards({
    persistence: { load: async () => stored, save: async (items) => { stored = items; return { persisted: true }; } },
    eventTarget: { dispatchEvent() {} },
    createEvent: (type) => ({ type }),
  });
}

test('cards without a known deck join one deck, and deleting a deck removes its cards', async () => {
  const cards = cardsModel([
    { id: '1', front: 'a', back: 'b', deckId: 'de' },
    { id: '2', front: 'c', back: 'd' },
    { id: '3', front: 'e', back: 'f', deckId: 'gone' },
  ]);
  await cards.init();
  assert.equal(await cards.adoptOrphans(['de'], 'de'), 2);
  assert.equal(cards.countByDeck('de'), 3);
  assert.equal(await cards.adoptOrphans(['de'], 'de'), 0, 'nothing left to adopt');
  const added = await cards.add({ front: 'x', back: 'y', deckId: 'es' });
  assert.equal(added.deckId, 'es');
  assert.equal(await cards.deleteDeck('de'), 3);
  assert.deepEqual(cards.getAll().map((c) => c.id), [added.id]);
});

test('storage keeps a card deck and backups carry the decks optionally', () => {
  const storage = createStorage({ localStorage: memoryStorage(), indexedDB: {} });
  const [card] = storage._normalizeCards([{ id: 'c', front: 'a', back: 'b', deckId: 'd1' }]);
  assert.equal(card.deckId, 'd1');
  assert.equal('deckId' in storage._normalizeCards([{ id: 'c', front: 'a', back: 'b' }])[0], false);

  const settings = { translation: { source: 'sk', target: 'en' }, fontSizes: { front: 100, back: 100 }, showArrows: true };
  const json = storage.exportData([card], settings, new Date(0), { list: [{ id: 'd1', name: 'Nemčina', lang: 'de', native: 'sk' }], activeId: 'd1' });
  const parsed = storage.parseImportData(json);
  assert.equal(parsed.decks[0].name, 'Nemčina');
  assert.equal(parsed.activeDeckId, 'd1');
  assert.equal(parsed.cards[0].deckId, 'd1');

  const withoutDecks = storage.parseImportData(storage.exportData([card], settings, new Date(0)));
  assert.equal(withoutDecks.decks, null);
});

function fakeDocument() {
  const classList = () => {
    const values = new Set();
    return { toggle: (n, f) => (f ? values.add(n) : values.delete(n)), contains: (n) => values.has(n) };
  };
  const button = () => ({ classList: classList(), setAttribute() {}, textContent: '' });
  const nodes = {
    'btn-prev': { classList: classList() }, 'btn-next': { classList: classList() },
    'btn-favorites-view': button(), 'btn-card-favorite': button(),
    'card-area': { classList: classList() }, 'empty-state': { classList: classList() },
    'favorites-empty-state': { classList: classList() }, app: { classList: classList() },
  };
  return { getElementById: (id) => nodes[id], nodes };
}

test('the slider and search only see the active deck', () => {
  const all = [
    { id: 'a', front: 'der Hund', back: 'pes', deckId: 'de' },
    { id: 'b', front: 'el perro', back: 'pes', deckId: 'es' },
    { id: 'c', front: 'die Katze', back: 'mačka', deckId: 'de' },
  ];
  let deckId = 'de';
  const shown = [];
  const slider = {
    init: (items) => shown.push(items.map((c) => c.id)),
    setCards: (items) => shown.push(items.map((c) => c.id)),
    setOnEditCard() {}, setOnStateChange() {}, getCurrentCardId: () => null,
    showIndex: (index) => shown.push(['index', index]),
  };
  const document = fakeDocument();
  const ui = createUI({
    cardsModel: { getAll: () => all, getById: (id) => all.find((c) => c.id === id) },
    slider, document, localStorage: memoryStorage(), getDeckId: () => deckId,
  });
  ui.init();
  assert.deepEqual(shown.at(-1), ['a', 'c']);
  deckId = 'es';
  ui.switchDeck();
  assert.deepEqual(shown.at(-1), ['b']);
  assert.equal(document.nodes.app.classList.contains('is-empty'), false);

  deckId = 'de';
  ui.switchDeck();
  const el = (value = '') => ({ value, textContent: '', classList: { add() {}, remove() {} }, focus() {} });
  const search = createSearchController({
    elements: { headerActions: el(), searchBar: el(), input: el('Katze'), feedback: el() },
    cards: { getAll: () => all }, ui, setTimer() {},
  });
  assert.equal(search.search(), 1, 'the index is within the deck, not the whole collection');

  deckId = 'none';
  ui.switchDeck();
  assert.equal(document.nodes.app.classList.contains('is-empty'), true);
});

test('deck labels count cards in Slovak and warn before deleting cards', () => {
  const deck = { name: 'Nemčina', lang: 'de', native: 'sk' };
  assert.equal(deckSummary(deck, 1), '1 karta · Slovenčina → Nemčina');
  assert.equal(deckSummary(deck, 3), '3 karty · Slovenčina → Nemčina');
  assert.equal(deckSummary(deck, 5), '5 kariet · Slovenčina → Nemčina');
  assert.match(getDeckDeleteCopy(deck, 4).message, /spolu s 4 kartami/);
  assert.doesNotMatch(getDeckDeleteCopy(deck, 0).message, /kart/);
});
