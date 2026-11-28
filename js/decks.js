import { isLanguage } from './languages.js';

export const DECKS_KEY = 'laword_decks';
export const ACTIVE_DECK_KEY = 'laword_active_deck';
export const DECKS_VERSION_KEY = 'laword_decks_version';
const DECKS_VERSION = '2';
export const DEFAULT_DECK_NAME = 'Moje karty';
export const DECK_NAME_MAX = 40;
const FALLBACK_LANGUAGES = { lang: 'en', native: 'sk' };

/**
 * A deck is one language being learned. The front of a card is in the
 * learner's own language (`native`), the back in the language being learned
 * (`lang`): you see your word and recall the foreign one.
 */
export function normalizeDeck(value, { now = () => Date.now(), id } = {}) {
  if (!value || typeof value !== 'object') throw new Error('Invalid deck');
  const name = String(value.name || '').trim().slice(0, DECK_NAME_MAX);
  const deckId = String(value.id || id || '').replace(/[^a-z0-9_-]/gi, '');
  if (!name || !deckId) throw new Error('Invalid deck');
  const lang = isLanguage(value.lang) ? value.lang : FALLBACK_LANGUAGES.lang;
  let native = isLanguage(value.native) ? value.native : FALLBACK_LANGUAGES.native;
  if (native === lang) native = lang === 'sk' ? 'en' : 'sk';
  const createdAt = Number.isFinite(value.createdAt) ? value.createdAt : now();
  return { id: deckId, name, lang, native, createdAt };
}

export function normalizeDecks(value, options) {
  if (!Array.isArray(value)) throw new Error('Invalid decks');
  const seen = new Set();
  return value.map((deck) => normalizeDeck(deck, options)).filter((deck) => {
    if (seen.has(deck.id)) return false;
    seen.add(deck.id);
    return true;
  });
}

export function createDecks({
  localStorage = globalThis.localStorage,
  now = () => Date.now(),
  random = () => Math.random(),
} = {}) {
  let items = [];
  let activeId = null;

  const generateId = () => 'd' + now().toString(36) + random().toString(36).slice(2, 7);

  function persist() {
    try {
      localStorage.setItem(DECKS_KEY, JSON.stringify(items));
      if (activeId) localStorage.setItem(ACTIVE_DECK_KEY, activeId);
    } catch (error) {
      console.error('Balíčky sa nepodarilo uložiť:', error);
    }
  }

  function read() {
    try {
      return normalizeDecks(JSON.parse(localStorage.getItem(DECKS_KEY) || '[]'), { now });
    } catch {
      return [];
    }
  }

  const decks = {
    /**
     * Loads the decks, creating the first one from the old global translation
     * languages when there is none yet, so existing users keep their setup.
     */
    load(legacyLanguages = null) {
      items = read();
      // Version 1 (one afternoon in November 2026) put the learned language on the front.
      // The app is for Slovak speakers, so a deck that "learns Slovak" was really the other way round.
      let version = null;
      try { version = localStorage.getItem(DECKS_VERSION_KEY); } catch { /* none */ }
      if (version !== DECKS_VERSION) {
        items = items.map((deck) => (deck.lang === 'sk' && deck.native !== 'sk'
          ? { ...deck, lang: deck.native, native: 'sk' }
          : deck));
        try { localStorage.setItem(DECKS_VERSION_KEY, DECKS_VERSION); } catch { /* retried next load */ }
      }
      if (items.length === 0) {
        const source = legacyLanguages?.source;
        const target = legacyLanguages?.target;
        items = [normalizeDeck({
          id: generateId(),
          name: DEFAULT_DECK_NAME,
          // The old settings translated the front (source) into the back (target).
          native: isLanguage(source) ? source : FALLBACK_LANGUAGES.native,
          lang: isLanguage(target) ? target : FALLBACK_LANGUAGES.lang,
        }, { now })];
      }
      let stored = null;
      try { stored = localStorage.getItem(ACTIVE_DECK_KEY); } catch { /* none */ }
      activeId = items.some((deck) => deck.id === stored) ? stored : items[0].id;
      persist();
      return decks.list();
    },

    list: () => items.map((deck) => ({ ...deck })),
    get: (id) => {
      const deck = items.find((item) => item.id === id);
      return deck ? { ...deck } : null;
    },
    active: () => decks.get(activeId),
    activeId: () => activeId,

    /** The front (own language) is translated into the back (language learned). */
    translationLanguages() {
      const deck = decks.active();
      return deck
        ? { source: deck.native, target: deck.lang }
        : { source: FALLBACK_LANGUAGES.native, target: FALLBACK_LANGUAGES.lang };
    },

    setActive(id) {
      if (!items.some((deck) => deck.id === id)) return false;
      activeId = id;
      persist();
      return true;
    },

    add({ name, lang, native }) {
      const deck = normalizeDeck({ id: generateId(), name, lang, native }, { now });
      items.push(deck);
      persist();
      return { ...deck };
    },

    update(id, patch) {
      const index = items.findIndex((deck) => deck.id === id);
      if (index === -1) return null;
      items[index] = normalizeDeck({ ...items[index], ...patch, id }, { now });
      persist();
      return { ...items[index] };
    },

    /** The last deck stays: the app always has somewhere to put a card. */
    remove(id) {
      if (items.length <= 1) return false;
      const index = items.findIndex((deck) => deck.id === id);
      if (index === -1) return false;
      items.splice(index, 1);
      if (activeId === id) activeId = items[0].id;
      persist();
      return true;
    },

    /** Replaces every deck, as an import does; an empty list keeps the current ones. */
    replaceAll(value, preferredActiveId = null) {
      const next = normalizeDecks(value, { now });
      if (next.length === 0) return false;
      items = next;
      activeId = items.some((deck) => deck.id === preferredActiveId) ? preferredActiveId : items[0].id;
      persist();
      return true;
    },
  };

  return decks;
}

export const decks = createDecks();
